const {
  AudioPlayerStatus,
  VoiceConnectionStatus,
  createAudioPlayer,
  createAudioResource,
  joinVoiceChannel,
  getVoiceConnection,
  entersState,
  NoSubscriberBehavior,
  StreamType,
} = require('@discordjs/voice');
const logger = require('./logger');
const ytdlp = require('./ytdlp');
const store = require('./store');
const djmode = require('./djmode');
const transition = require('./transition');
const bpm = require('./bpm');
const { settings } = require('../config');

// Tiempo que el bot permanece en el canal sin canciones antes de desconectarse.
const IDLE_DISCONNECT_MS = 30_000;
// Tiempo que el bot espera si el canal de voz se queda sin humanos.
const EMPTY_CHANNEL_MS = 15_000;
// Tiempo máximo que se espera a que la conexión reconecte tras desconectarse.
const RECONNECT_TIMEOUT_MS = 8_000;
// Máximo de canciones en el historial.
const HISTORY_LIMIT = 50;
// Cada cuánto se guarda la posición de reproducción (ms).
const POSITION_SAVE_INTERVAL_MS = 10_000;
// Máximo de pistas que se saltan al reanudar (evita bucles con pistas rotas).
const MAX_RESUME_SKIPS = 3;

// Una cola por servidor (guildId -> estado)
const queues = new Map();

const GUILDS_FILE = 'guilds';
const QUEUES_FILE = 'queues';
const HISTORY_FILE = 'history';

// --- Persistencia ---

function guildStore() {
  return store.load(GUILDS_FILE, {});
}

function persistGuild(guildId) {
  const queue = queues.get(guildId);
  if (!queue) return;
  const data = guildStore();
  // Fusionar (no reemplazar): otros comandos guardan aquí claves propias (p. ej. djRoleId).
  data[guildId] = {
    ...data[guildId],
    volume: queue.volume,
    loop: queue.loop,
    autoplay: queue.autoplay,
    djMode: queue.djMode,
    djUserId: queue.djUserId,
    textChannelId: queue.textChannel?.id ?? null,
  };
  store.save(GUILDS_FILE);
}

// Persiste el historial de reproducción por servidor.
function persistHistory(guildId) {
  const queue = queues.get(guildId);
  if (!queue) return;
  const data = store.load(HISTORY_FILE, {});
  data[guildId] = queue.history.slice(-HISTORY_LIMIT);
  store.save(HISTORY_FILE);
}

// ¿Hay audio realmente en curso (sonando o en pausa)? Distinto de "cargando" o "idle".
function isPlayerActive(queue) {
  const status = queue.player.state.status;
  return status === 'playing' || status === 'paused' || status === 'autopaused';
}

// Posición real de la pista actual: el punto de inicio del stream (seek) más lo
// reproducido desde entonces. `playbackDuration` por sí solo parte de 0 tras un seek.
function currentPositionMs(queue) {
  return (queue.positionBaseMs ?? 0) + (queue.player.state.playbackDuration ?? 0);
}

// Serializa el estado reproducible de una cola (sin procesos ni player).
function serializeQueue(queue) {
  if (!queue || (!queue.current && queue.songs.length === 0)) return null;
  const positionMs = currentPositionMs(queue);
  return {
    current: queue.current,
    songs: queue.songs,
    positionMs,
    // Sin conexión (cola restaurada sin reproducir) se conserva el último canal conocido.
    voiceChannelId: queue.connection?.joinConfig.channelId ?? queue.channel?.id ?? null,
    textChannelId: queue.textChannel?.id ?? null,
    volume: queue.volume,
    loop: queue.loop,
    autoplay: queue.autoplay,
    djMode: queue.djMode,
    djUserId: queue.djUserId,
    djPicked: (queue.djPicked ?? []).slice(-djmode.PICKED_LIMIT),
    savedAt: Date.now(),
  };
}

function persistQueues() {
  const data = {};
  for (const [guildId, queue] of queues) {
    const serialized = serializeQueue(queue);
    if (serialized) data[guildId] = serialized;
  }
  const cache = store.load(QUEUES_FILE, {});
  // Reemplaza el contenido conservando la referencia.
  for (const key of Object.keys(cache)) delete cache[key];
  Object.assign(cache, data);
  store.save(QUEUES_FILE);
}

// --- Utilidades de proceso ---

function killProcesses(queue) {
  if (!queue.procs) return;
  for (const proc of queue.procs) {
    try {
      proc.kill('SIGKILL');
    } catch {}
  }
  queue.procs = null;
}

// Cierra la precarga si existe y no se ha usado.
function closePrefetch(queue) {
  if (!queue.prefetch) return;
  ytdlp.closeOpened(queue.prefetch.opened);
  queue.prefetch = null;
}

function clearTimers(queue) {
  if (queue.idleTimer) {
    clearTimeout(queue.idleTimer);
    queue.idleTimer = null;
  }
  if (queue.leaveTimer) {
    clearTimeout(queue.leaveTimer);
    queue.leaveTimer = null;
  }
  if (queue.positionTimer) {
    clearInterval(queue.positionTimer);
    queue.positionTimer = null;
  }
}

// Cierra el mezclador y cualquier cruce pendiente. Idempotente: se llama al
// terminar/saltar la pista, al destruir la cola y antes de construir otro.
function teardownMix(queue) {
  const rec = queue.transition;
  if (rec) {
    if (rec.spawnTimer) clearTimeout(rec.spawnTimer);
    if (rec.fadeTimer) clearTimeout(rec.fadeTimer);
    queue.transition = null;
  }
  queue.tempoRatio = 1;
  const mixer = queue.mixer;
  if (mixer) {
    queue.mixer = null;
    mixer.destroy();
    mixer.removeAllListeners();
  }
}

// --- Ciclo de vida del estado ---

function destroyQueue(guildId, { persist = true } = {}) {
  const queue = queues.get(guildId);
  if (!queue) return;
  // Borrar del mapa primero evita recursión al disparar VoiceConnectionStatus.Destroyed.
  queues.delete(guildId);
  clearTimers(queue);
  killProcesses(queue);
  closePrefetch(queue);
  teardownMix(queue);
  const connection = queue.connection;
  queue.connection = null;
  if (connection) {
    try {
      connection.destroy();
    } catch {}
  }
  if (persist) persistQueues();
}

function scheduleIdleDisconnect(guildId) {
  const queue = queues.get(guildId);
  if (!queue) return;
  if (queue.idleTimer) clearTimeout(queue.idleTimer);
  queue.idleTimer = setTimeout(() => destroyQueue(guildId), IDLE_DISCONNECT_MS);
}

function connectToChannel(queue, guildId, channel) {
  const connection = joinVoiceChannel({
    channelId: channel.id,
    guildId: channel.guild.id,
    adapterCreator: channel.guild.voiceAdapterCreator,
  });
  queue.connection = connection;
  connection.subscribe(queue.player);

  connection.on(VoiceConnectionStatus.Disconnected, async () => {
    try {
      await Promise.race([
        entersState(connection, VoiceConnectionStatus.Signalling, RECONNECT_TIMEOUT_MS),
        entersState(connection, VoiceConnectionStatus.Connecting, RECONNECT_TIMEOUT_MS),
      ]);
    } catch {
      logger.warn('Conexión de voz perdida; desconectando.');
      destroyQueue(guildId);
    }
  });

  connection.on(VoiceConnectionStatus.Destroyed, () => {
    if (queues.has(guildId)) destroyQueue(guildId);
  });

  return connection;
}

// --- Panel (callback inyectado por lib/ui.js) ---

let onQueueUpdate = () => {};
function setQueueUpdateHandler(handler) {
  onQueueUpdate = handler;
}

function notifyUpdate(guildId) {
  try {
    onQueueUpdate(guildId, queues.get(guildId));
  } catch (err) {
    logger.debug('No se pudo actualizar el panel:', err.message);
  }
}

// --- Estado ---

function getQueue(guildId) {
  if (!queues.has(guildId)) {
    const player = createAudioPlayer({ behaviors: { noSubscriber: NoSubscriberBehavior.Pause } });
    // Ajustes persistidos del servidor.
    const saved = guildStore()[guildId] || {};
    const queue = {
      current: null,
      songs: [],
      player,
      connection: null,
      channel: null,
      textChannel: null,
      procs: null,
      prefetch: null, // { song, opened } de la siguiente pista
      loading: null,
      skipFlag: false,
      loop: saved.loop ?? 'off', // 'off' | 'track' | 'queue'
      volume: saved.volume ?? 1, // 0..2
      autoplay: saved.autoplay ?? false, // encolar relacionadas al terminar
      djMode: saved.djMode ?? false, // sesión DJ: relleno proactivo desde la biblioteca
      djUserId: saved.djUserId ?? null, // usuario cuya biblioteca alimenta la sesión
      djPicked: [], // urls elegidas por el DJ en la sesión actual (evita repetir)
      positionBaseMs: 0, // desde dónde empezó el stream actual (seek)
      restart: null, // { seekMs }: reiniciar la pista actual en vez de avanzar (cambio de volumen)
      mixer: null, // PcmMix (solo modo DJ con transiciones): null = camino normal
      transition: null, // { plan, incoming, spawnTimer, fadeTimer, ratio, style }: cruce en curso
      tempoRatio: 1, // tempo al que suena la actual (1 = sin atempo)
      mixIndex: 0, // índice de rotación de estilos de cruce
      history: store.load(HISTORY_FILE, {})[guildId] ?? [],
      resource: null,
      idleTimer: null,
      leaveTimer: null,
      positionTimer: null,
      panelMessage: null,
    };

    player.on(AudioPlayerStatus.Idle, () => onTrackEnd(guildId));
    player.on('error', (err) => logger.error('Error en el reproductor:', err.message));

    queues.set(guildId, queue);
  }
  return queues.get(guildId);
}

// Lista completa para mostrar y para posiciones: [actual, ...enEspera].
function getList(queue) {
  return queue.current ? [queue.current, ...queue.songs] : [...queue.songs];
}

// Inicia el guardado periódico de la posición de reproducción.
function startPositionTicker(guildId) {
  const queue = queues.get(guildId);
  if (!queue) return;
  if (queue.positionTimer) return;
  queue.positionTimer = setInterval(() => persistQueues(), POSITION_SAVE_INTERVAL_MS);
}

// Se dispara cuando termina o se salta la canción actual.
function onTrackEnd(guildId) {
  const queue = queues.get(guildId);
  if (!queue) return;
  killProcesses(queue);
  // El recurso murió: con él, el mezclador y cualquier cruce a medias.
  teardownMix(queue);

  // Reinicio de la MISMA pista (p. ej. al cambiar el volumen): no avanza la cola.
  if (queue.restart && queue.current) {
    const { seekMs } = queue.restart;
    queue.restart = null;
    queue.skipFlag = false;
    playCurrent(guildId, seekMs);
    return;
  }
  queue.restart = null;

  const skipFlag = queue.skipFlag;
  queue.skipFlag = false;
  const current = queue.current;

  // Repetir pista (salvo salto explícito). Descarta la precarga.
  if (!skipFlag && queue.loop === 'track' && current) {
    closePrefetch(queue);
    playCurrent(guildId);
    return;
  }

  // Repetir cola: la actual vuelve al final.
  if (queue.loop === 'queue' && current) {
    queue.songs.push(current);
  }

  // Avanzar a la siguiente.
  queue.current = queue.songs.shift() ?? null;
  if (!queue.current) closePrefetch(queue);

  // Modo DJ: pide el siguiente bloque ANTES de que se agote la cola (baja reserva).
  // Si la sesión DJ está activa, el relleno es suyo y manda sobre el autoplay.
  if (queue.djMode && queue.songs.length <= djmode.LOW_WATER) djFill(guildId);

  if (queue.current && queue.channel) {
    playCurrent(guildId);
    return;
  }

  // Cola vacía: con el modo DJ activo, el bloque nuevo lo está poniendo ya
  // djFill (de arriba); sin él, ronda la radio tradicional de relacionadas.
  if (queue.autoplay && current && !skipFlag && !queue.djMode) {
    autoQueueRelated(guildId, current);
    return;
  }

  notifyUpdate(guildId);
  scheduleIdleDisconnect(guildId);
  persistQueues();
}

// Encola canciones relacionadas cuando la cola se queda vacía (radio infinita).
// Evita repetir lo ya reproducido recientemente y no reencola el mismo seed.
const autoQueueInFlight = new Set();

async function autoQueueRelated(guildId, seed) {
  const queue = queues.get(guildId);
  if (!queue || autoQueueInFlight.has(guildId)) return;
  if (queue.autoSeed === seed.url) return; // evita bucle con el mismo seed
  autoQueueInFlight.add(guildId);

  try {
    const related = await ytdlp.resolveRelated(seed.url, 10);
    const q = queues.get(guildId);
    if (!q || !q.autoplay) return;

    // Filtrar las que ya están en la cola o en el historial reciente.
    const seen = new Set(q.history.map((h) => h.url));
    seen.add(seed.url);
    for (const s of q.songs) seen.add(s.url);
    const fresh = related.filter((s) => !seen.has(s.url));

    if (fresh.length === 0) {
      notifyUpdate(guildId);
      scheduleIdleDisconnect(guildId);
      persistQueues();
      return;
    }

    q.autoSeed = seed.url;
    // Encolar unas cuantas (no todas) para no crecer sin control.
    for (const song of fresh.slice(0, 5)) {
      song.requestedBy = null;
      enqueue(guildId, song);
    }
    logger.info(`Autoplay: encoladas ${Math.min(fresh.length, 5)} relacionadas de "${seed.title}".`);
    // Si la cola estaba vacía, arrancar la reproducción (con guarda de carga en curso).
    if (q.current) ensurePlaying(guildId, q.channel);
    notifyUpdate(guildId);
  } catch (err) {
    logger.debug('Autoplay falló:', err.message);
    const q = queues.get(guildId);
    if (q) {
      notifyUpdate(guildId);
      scheduleIdleDisconnect(guildId);
      persistQueues();
    }
  } finally {
    autoQueueInFlight.delete(guildId);
  }
}

// --- Modo DJ: sesión infinita personalizada ---

// Rellena la cola con un bloque del DJ. La selección es pura (lib/djmode.js);
// aquí solo se orquesta: descubrimiento por yt-dlp, encolado y arranque.
const djFillInFlight = new Set();

async function djFill(guildId) {
  const queue = queues.get(guildId);
  if (!queue || !queue.djMode || djFillInFlight.has(guildId)) return false;
  djFillInFlight.add(guildId);

  try {
    const { favs, playlistSongs } = queue.djUserId
      ? djmode.libraryFor(queue.djUserId)
      : { favs: [], playlistSongs: [] };
    const plan = djmode.pickBlock({
      favs,
      playlistSongs,
      history: queue.history,
      current: queue.current,
      queueUrls: [queue.current?.url, ...queue.songs.map((s) => s.url)].filter(Boolean),
      picked: queue.djPicked,
      maxDuration: settings.maxSongDuration,
    });
    const songs = [...plan.songs];

    // Descubrimiento: relacionadas de la semilla para completar el bloque.
    const seen = djmode.buildSeen({
      history: queue.history,
      queueUrls: [queue.current?.url, ...queue.songs.map((s) => s.url), ...songs.map((s) => s.url)],
      picked: queue.djPicked,
    });
    if (songs.length < djmode.BLOCK_SIZE && plan.seed) {
      const need = djmode.BLOCK_SIZE - songs.length;
      try {
        const related = await ytdlp.resolveRelated(plan.seed, need);
        for (const s of related) {
          if (songs.length >= djmode.BLOCK_SIZE) break;
          if (!s?.url || seen.has(s.url)) continue;
          if (settings.maxSongDuration > 0 && s.duration && s.duration > settings.maxSongDuration) continue;
          seen.add(s.url);
          songs.push(s);
        }
      } catch (err) {
        logger.debug('DJ: descubrimiento falló:', err.message);
      }
    }

    // Si el descubrimiento vino corto (o falló), completa con la biblioteca sobrante.
    for (const s of plan.rest) {
      if (songs.length >= djmode.BLOCK_SIZE) break;
      if (!s?.url || seen.has(s.url)) continue;
      seen.add(s.url);
      songs.push(s);
    }

    // La cola pudo cambiar mientras se descubría: revalidar antes de encolar.
    const q = queues.get(guildId);
    if (!q || !q.djMode) return false;
    const fresh = djmode.buildSeen({
      history: q.history,
      queueUrls: [q.current?.url, ...q.songs.map((s) => s.url)],
      picked: q.djPicked,
    });

    let added = 0;
    for (const song of songs) {
      if (fresh.has(song.url)) continue; // se encoló mientras descubríamos
      song.requestedBy = null; // la sesión la pincha el DJ, no un oyente concreto
      const res = enqueue(guildId, song);
      if (!res.ok) break; // cola llena o canción demasiado larga
      fresh.add(song.url);
      q.djPicked.push(song.url);
      added++;
    }
    q.djPicked = q.djPicked.slice(-djmode.PICKED_LIMIT);

    if (added > 0) {
      logger.info(`DJ: bloque con ${added} pistas para la sesión de ${q.djUserId ?? 'usuario anónimo'}.`);
      // Si la cola estaba vacía, el primer enqueue ya puso la actual: arrancar.
      if (q.current) ensurePlaying(guildId, q.channel);
    }
    notifyUpdate(guildId);
    persistQueues();
    return added > 0;
  } finally {
    djFillInFlight.delete(guildId);
  }
}

// Obtiene el stream de la pista actual: usa la precarga si coincide, o lo abre.
async function acquireOpened(queue, song) {
  if (queue.prefetch && queue.prefetch.song === song) {
    const opened = queue.prefetch.opened;
    queue.prefetch = null;
    return opened;
  }
  closePrefetch(queue);
  return ytdlp.openStream(song.url);
}

// Abre la siguiente pista en segundo plano para reducir el silencio entre canciones.
function maybePrefetch(guildId) {
  const queue = queues.get(guildId);
  if (!queue || !settings.prefetch) return;
  const next = queue.songs[0];
  if (!next) return;
  if (queue.prefetch && queue.prefetch.song === next) return; // ya precargada

  closePrefetch(queue);
  ytdlp
    .openStream(next.url, 2)
    .then((opened) => {
      const q = queues.get(guildId);
      // Descartar si la cola cambió o ya no es la siguiente.
      if (!q || q.songs[0] !== next) {
        ytdlp.closeOpened(opened);
        return;
      }
      if (q.prefetch) ytdlp.closeOpened(q.prefetch.opened);
      q.prefetch = { song: next, opened };
      logger.debug('Pista precargada:', next.title);
    })
    .catch(() => {
      // Sin precarga: se abrirá en su momento.
    });
}

// Prepara y reproduce queue.current. `seekMs` permite reanudar desde una posición.
async function playCurrent(guildId, seekMs = 0) {
  const queue = queues.get(guildId);
  if (!queue || !queue.current) return;
  const song = queue.current;

  if (queue.idleTimer) {
    clearTimeout(queue.idleTimer);
    queue.idleTimer = null;
  }
  if (!queue.connection && queue.channel) connectToChannel(queue, guildId, queue.channel);

  logger.info('Transmitiendo audio con yt-dlp...');
  queue.loading = song;

  let opened;
  try {
    opened = await acquireOpened(queue, song);
  } catch (err) {
    logger.error('Error al preparar el audio:', err.message);
    queue.loading = null;
    // Pista rota: saltar y continuar.
    handleTrackFailure(guildId);
    return;
  }

  queue.loading = null;

  // La pista pudo cambiar o saltarse mientras se preparaba: descartar.
  if (!queues.has(guildId) || queue.current !== song || queue.skipFlag) {
    ytdlp.closeOpened(opened);
    if (queues.has(guildId) && queue.current === song && queue.skipFlag) {
      onTrackEnd(guildId);
    }
    return;
  }

  // Modo DJ con transiciones: PCM en Node desde el primer frame (opus directo
  // no se puede sumar) para poder solapar la salida con la entrada después.
  teardownMix(queue);
  let resource;
  if (useMixMode(queue, song)) {
    const pcm = ytdlp.pcmFromOpened(opened, { volume: queue.volume, seekMs });
    const mixer = new transition.PcmMix();
    mixer.addSource(pcm.stream, { procs: pcm.procs, song });
    mixer.on('mixdone', () => finishTransition(guildId));
    mixer.on('sourcegone', (info) => onSourceGone(guildId, info));
    queue.mixer = mixer;
    queue.procs = pcm.procs;
    resource = createAudioResource(mixer.out, { inputType: StreamType.Raw });
  } else {
    const built = ytdlp.resourceFromOpened(opened, { volume: queue.volume, seekMs });
    queue.procs = built.procs;
    resource = built.resource;
  }
  queue.resource = resource;

  if (queue.history[queue.history.length - 1]?.url !== song.url) {
    queue.history.push({ title: song.title, url: song.url, duration: song.duration, requestedBy: song.requestedBy });
    if (queue.history.length > HISTORY_LIMIT) queue.history.shift();
    persistHistory(guildId);
  }
  logger.info('Reproduciendo:', song.title);
  queue.player.play(resource);
  queue.positionBaseMs = seekMs;
  queue.tempoRatio = 1; // cada pista arranca con su tempo natural
  queue.failStreak = 0; // la racha de fallos es de pistas CONSECUTIVAS
  notifyUpdate(guildId);
  startPositionTicker(guildId);
  persistQueues();

  // Precargar la siguiente mientras suena esta.
  maybePrefetch(guildId);
  // Análisis de BPM en paralelo (actual + siguiente) para el próximo cruce.
  maybeAnalyze(guildId);
  // Programar el cruce con la siguiente si hay mezclador activo.
  armTransition(guildId);
}

// Gestiona una pista que no se pudo preparar (veneno): salta sin bucle.
function handleTrackFailure(guildId) {
  const queue = queues.get(guildId);
  if (!queue) return;
  queue.failStreak = (queue.failStreak ?? 0) + 1;
  if (queue.failStreak > MAX_RESUME_SKIPS) {
    logger.warn('Demasiadas pistas con error seguidas; deteniendo la cola.');
    queue.current = null;
    queue.songs = [];
    queue.failStreak = 0;
    notifyUpdate(guildId);
    scheduleIdleDisconnect(guildId);
    persistQueues();
    return;
  }
  queue.skipFlag = true;
  onTrackEnd(guildId);
}

// --- Transiciones DJ (cruce solapado con emparejamiento de BPM) ---

// ¿Esta reproducción debe pasar por el mezclador? Solo modo DJ con
// transiciones activas y duración conocida (sin ella no hay cuándo cruzar).
function useMixMode(queue, song) {
  return !!(queue.djMode && settings.transitions && song?.duration);
}

// Lanza el análisis de BPM de la actual y de la siguiente (en segundo plano).
function maybeAnalyze(guildId) {
  const queue = queues.get(guildId);
  if (!queue || !queue.djMode || !settings.transitions) return;
  if (queue.current?.url) bpm.ensure(queue.current.url).catch(() => {});
  if (queue.songs[0]?.url) bpm.ensure(queue.songs[0].url).catch(() => {});
}

// Programa el cruce con la pista siguiente (solo con mezclador activo).
function armTransition(guildId) {
  const queue = queues.get(guildId);
  if (!queue || !queue.mixer || queue.transition || !queue.current?.duration) return;
  if (queue.loop === 'track') return; // la actual se repite: corte seco

  const plan = transition.plan({
    durationMs: (queue.current.duration * 1000) / (queue.tempoRatio || 1),
    fadeMs: settings.transitionFadeMs,
    leadMs: settings.transitionLeadMs,
    seekMs: currentPositionMs(queue),
  });
  if (!plan.ok) {
    logger.debug(`Sin cruce para "${queue.current.title}": ${plan.reason}`);
    return;
  }

  const rec = {
    plan,
    songA: queue.current,
    nextUrl: queue.songs[0]?.url ?? null, // si cambia la cola, no cruzamos
    style: djmode.styleFor(queue.mixIndex++, settings.transitionStyle),
    armAt: Date.now(),
    spawnTimer: null,
    fadeTimer: null,
    incoming: null,
    ratio: 1,
  };
  rec.spawnTimer = setTimeout(() => spawnIncoming(guildId), plan.spawnInMs);
  queue.transition = rec;
}

// Abre la pista entrante (con su BPM ya empatado) y la deja en búfer.
async function spawnIncoming(guildId) {
  const queue = queues.get(guildId);
  const rec = queue?.transition;
  if (!queue || !rec || queue.transition !== rec) return;
  const next = queue.songs[0];

  const gate = transition.shouldOpen({
    enabled: settings.transitions,
    djMode: queue.djMode,
    loop: queue.loop,
    skipFlag: queue.skipFlag,
    restart: queue.restart,
    hasMixer: !!queue.mixer,
    current: queue.current,
    next,
  });
  if (!gate.ok) return cancelTransition(guildId, gate.reason);
  if (rec.nextUrl && next.url !== rec.nextUrl) return cancelTransition(guildId, 'la cola cambió');

  // Sin los DOS BPM fiables no hay emparejamiento posible: corte seco.
  const tempo = transition.tempoPlan(bpm.get(rec.songA.url), bpm.get(next.url));
  if (!tempo.ok) return cancelTransition(guildId, tempo.reason);
  if (!transition.isEnoughAudio(next.duration * 1000, tempo.ratio, settings.transitionFadeMs)) {
    return cancelTransition(guildId, 'la entrante no alcanza para el cruce');
  }

  let opened = null;
  try {
    const reuse = queue.prefetch && queue.prefetch.song === next ? queue.prefetch.opened : null;
    if (reuse) queue.prefetch = null;
    opened = reuse ?? (await ytdlp.openStream(next.url, 2));

    // La cola pudo cambiar mientras se abría el stream.
    if (!queues.has(guildId) || queue.transition !== rec || queue.current !== rec.songA || queue.songs[0] !== next) {
      ytdlp.closeOpened(opened);
      return;
    }

    const pcm = ytdlp.pcmFromOpened(opened, { volume: queue.volume, filter: tempo.filter });
    opened = null; // su vida ya la lleva el mezclador
    rec.incoming = queue.mixer.addSource(pcm.stream, { procs: pcm.procs, song: next });
    rec.ratio = tempo.ratio;
    queue.procs.push(...pcm.procs);

    // El cruce empieza en `fadeInMs` desde que se armó (el búfer ya va listo).
    const wait = Math.max(0, rec.armAt + rec.plan.fadeInMs - Date.now());
    rec.fadeTimer = setTimeout(() => beginMixFade(guildId), wait);
    logger.debug(
      `Cruce preparado: "${next.title}" entra en ${(wait / 1000).toFixed(1)}s (tempo x${tempo.ratio.toFixed(3)})`,
    );
  } catch (err) {
    logger.debug(`No se pudo preparar el cruce: ${err.message}`);
    ytdlp.closeOpened(opened);
    cancelTransition(guildId, 'apertura fallida');
  }
}

// Inicia el cruce propiamente dicho (disparado al llegar el momento).
function beginMixFade(guildId) {
  const queue = queues.get(guildId);
  const rec = queue?.transition;
  if (!queue || !rec || queue.transition !== rec || !queue.mixer || !rec.incoming) return;
  if (queue.skipFlag || queue.restart) return cancelTransition(guildId, 'salto o reinicio');
  const ok = queue.mixer.beginMix({ fadeFrames: rec.plan.fadeFrames, effect: rec.style });
  if (!ok) cancelTransition(guildId, 'no se pudo iniciar el cruce');
}

// Aborta el cruce pendiente/en curso. El saliente no se toca: si el cruce ya
// había empezado, el mezclador le devuelve el nivel total en 80 ms.
function cancelTransition(guildId, reason) {
  const queue = queues.get(guildId);
  if (!queue) return;
  const rec = queue.transition;
  if (!rec) return;
  if (rec.spawnTimer) clearTimeout(rec.spawnTimer);
  if (rec.fadeTimer) clearTimeout(rec.fadeTimer);
  queue.transition = null;
  if (rec.incoming && queue.mixer) queue.mixer.removeSource(rec.incoming, reason);
  logger.debug(`Transición cancelada (${reason}).`);
}

// El mezclador avisa de que murió una fuente: si era la entrante, abortar.
function onSourceGone(guildId, { source, reason }) {
  const queue = queues.get(guildId);
  if (!queue || !queue.transition) return;
  if (queue.transition.incoming === source) cancelTransition(guildId, reason);
}

// El cruce terminó: el audio de la entrante ya está sonando, así que aquí se
// hace la contabilidad que haría onTrackEnd al acabar una pista normal.
function finishTransition(guildId) {
  const queue = queues.get(guildId);
  if (!queue || !queue.mixer) return;
  const rec = queue.transition;
  const incoming = rec?.incoming?.song ? rec.incoming.song : queue.mixer.incomingSource()?.song;
  if (!incoming) return;
  const outgoing = queue.current;

  if (rec) {
    if (rec.spawnTimer) clearTimeout(rec.spawnTimer);
    if (rec.fadeTimer) clearTimeout(rec.fadeTimer);
    queue.transition = null;
  }

  // La entrante pudo ser quitada de la cola a mitad de cruce: manda el audio.
  queue.songs = queue.songs.filter((s) => s !== incoming && s.url !== incoming.url);
  queue.current = incoming;
  queue.tempoRatio = rec?.ratio && Math.abs(rec.ratio - 1) >= 0.01 ? rec.ratio : 1;
  // La entrante arrancó en `incomingStartMs` del propio recurso (que sigue vivo).
  queue.positionBaseMs = -(queue.mixer.incomingStartMs ?? 0);
  queue.skipFlag = false;
  queue.restart = null;

  if (queue.history[queue.history.length - 1]?.url !== incoming.url) {
    queue.history.push({
      title: incoming.title,
      url: incoming.url,
      duration: incoming.duration,
      requestedBy: incoming.requestedBy,
    });
    if (queue.history.length > HISTORY_LIMIT) queue.history.shift();
    persistHistory(guildId);
  }

  // loop=queue: la saliente vuelve al final (lo haría onTrackEnd al acabar).
  if (queue.loop === 'queue' && outgoing) queue.songs.push(outgoing);

  // Modo DJ: pedir el siguiente bloque si baja la reserva.
  if (queue.djMode && queue.songs.length <= djmode.LOW_WATER) djFill(guildId);

  queue.procs = queue.mixer.procs();
  queue.failStreak = 0;
  logger.info('Transición completada →', incoming.title);
  armTransition(guildId); // encadenar el siguiente cruce
  notifyUpdate(guildId);
  persistQueues();
  maybePrefetch(guildId);
  maybeAnalyze(guildId);
}

// --- API para los comandos ---

// Encola una canción. Devuelve { ok, position, reason }.
function enqueue(guildId, song) {
  const queue = getQueue(guildId);

  if (settings.maxSongDuration > 0 && song.duration && song.duration > settings.maxSongDuration) {
    return { ok: false, reason: 'too-long' };
  }
  if (!queue.current) {
    queue.current = song;
    return { ok: true, position: 1 };
  }
  if (queue.songs.length >= settings.maxQueueSize) {
    return { ok: false, reason: 'queue-full' };
  }
  queue.songs.push(song);
  maybePrefetch(guildId);
  maybeAnalyze(guildId);
  persistQueues();
  return { ok: true, position: queue.songs.length + 1 };
}

// Inserta justo después de la actual. Devuelve false si la cola está llena.
function playNext(guildId, song) {
  const queue = getQueue(guildId);
  // Adelanta una pista: invalida cualquier cruce ya preparado con la siguiente.
  cancelTransition(guildId, 'playnext');
  if (!queue.current) {
    queue.current = song;
    return true;
  }
  if (queue.songs.length >= settings.maxQueueSize) return false;
  queue.songs.unshift(song);
  closePrefetch(queue);
  maybePrefetch(guildId);
  maybeAnalyze(guildId);
  persistQueues();
  return true;
}

// Inicia la reproducción si estaba detenida.
function ensurePlaying(guildId, channel, seekMs = 0) {
  const queue = getQueue(guildId);
  if (channel) queue.channel = channel;
  // Si ya se está preparando una pista, no cargar dos veces la misma.
  if (queue.loading) return;
  const status = queue.player.state.status;
  if (!status || status === 'idle') {
    if (queue.current) playCurrent(guildId, seekMs);
  }
}

// Detiene la reproducción y dispara el fin de pista. Si el player ya estaba
// idle (p. ej. una cola restaurada sin reproducir), stop() no emite el evento
// 'idle' y el cambio quedaría sin aplicar: en ese caso se avanza a mano.
function stopAndAdvance(guildId) {
  const queue = queues.get(guildId);
  if (!queue) return;
  const status = queue.player.state.status;
  if (!queue.loading && (!status || status === 'idle')) {
    onTrackEnd(guildId);
    return;
  }
  queue.player.stop();
}

// Salta la canción actual. `channel` (opcional) es el canal de voz del usuario,
// por si la cola estaba detenida y hay que conectar para reproducir la siguiente.
function skip(guildId, channel) {
  const queue = queues.get(guildId);
  if (!queue) return;
  if (channel) queue.channel = channel;
  cancelTransition(guildId, 'skip'); // un salto manual tira el cruce preparado
  queue.failStreak = 0;
  queue.restart = null; // un salto manual anula un reinicio pendiente
  queue.skipFlag = true;
  stopAndAdvance(guildId);
}

// Salta a la posición `pos` (1-based sobre la lista completa).
// `channel` (opcional): canal del usuario, por si la cola estaba detenida.
function jumpTo(guildId, pos, channel) {
  const queue = queues.get(guildId);
  if (!queue) return null;
  if (channel) queue.channel = channel;
  cancelTransition(guildId, 'skipto'); // salta o reinicia: el cruce ya no vale
  const list = getList(queue);
  const target = list[pos - 1];
  if (!target) return null;
  if (pos === 1) {
    // Ya es la actual: reiniciarla desde el principio (sin avanzar la cola).
    if (queue.current && isPlayerActive(queue)) {
      queue.restart = { seekMs: 0 };
      queue.player.stop();
    } else if (queue.current) {
      // Cola detenida sin reproducir: arrancarla desde el principio.
      ensurePlaying(guildId, channel);
    }
    return target;
  }
  queue.restart = null;
  queue.songs = queue.songs.slice(pos - 2);
  queue.skipFlag = true;
  closePrefetch(queue);
  stopAndAdvance(guildId);
  return target;
}

// Ajusta el volumen (0..2). Si hay un transformador en vivo lo usa; si no, reinicia
// la pista actual EN LA MISMA POSICIÓN con el nuevo volumen (el volumen se aplica en FFmpeg).
function setVolume(guildId, volume, channel) {
  const queue = queues.get(guildId);
  if (!queue) return;
  queue.volume = volume;
  persistGuild(guildId);
  persistQueues();
  if (queue.resource?.volume) {
    queue.resource.volume.setVolume(volume);
    return;
  }
  // Solo hay algo que reiniciar si realmente está sonando (o en pausa). Si se está
  // cargando, `playCurrent` ya leerá el volumen nuevo al construir el recurso.
  if (queue.current && isPlayerActive(queue)) {
    if (channel) queue.channel = channel;
    queue.restart = { seekMs: currentPositionMs(queue) };
    queue.player.stop();
  }
}

function setLoop(guildId, mode) {
  const queue = queues.get(guildId);
  if (!queue) return;
  // Repetir la pista actual es incompatible con pasar a la siguiente.
  if (mode === 'track') cancelTransition(guildId, 'loop por pista');
  queue.loop = mode;
  persistGuild(guildId);
  persistQueues();
}

function setAutoplay(guildId, on) {
  const queue = getQueue(guildId);
  queue.autoplay = !!on;
  persistGuild(guildId);
  return queue.autoplay;
}

// Activa o desactiva la sesión DJ. Al activar, recuerda a quién pertenece la
// biblioteca y dispara el primer bloque (o un relleno) sin esperar al fin de pista.
function setDjMode(guildId, on, userId = null, channel = null) {
  const queue = getQueue(guildId);
  queue.djMode = !!on;
  if (on) {
    if (userId) queue.djUserId = userId;
    if (channel) queue.channel = channel;
  } else {
    queue.djPicked = []; // la sesión se cierra: al reactivar, empieza de cero
    cancelTransition(guildId, 'modo DJ apagado');
  }
  persistGuild(guildId);
  persistQueues();
  if (on && queue.songs.length < djmode.BLOCK_SIZE) djFill(guildId);
  return queue.djMode;
}

function shuffle(guildId) {
  const queue = queues.get(guildId);
  if (!queue || queue.songs.length < 2) return false;
  // El orden cambia: la esperada para el cruce ya no es la misma.
  cancelTransition(guildId, 'shuffle');
  for (let i = queue.songs.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [queue.songs[i], queue.songs[j]] = [queue.songs[j], queue.songs[i]];
  }
  closePrefetch(queue);
  maybePrefetch(guildId);
  maybeAnalyze(guildId);
  persistQueues();
  return true;
}

// Quita la posición `pos` (1-based). Si es la actual, salta a la siguiente.
// `channel` (opcional): canal del usuario, por si la cola estaba detenida.
function removeAt(guildId, pos, channel) {
  const queue = queues.get(guildId);
  if (!queue) return null;
  if (channel) queue.channel = channel;
  const list = getList(queue);
  const removed = list[pos - 1];
  if (!removed) return null;
  if (pos === 1) {
    cancelTransition(guildId, 'posición 1');
    queue.restart = null;
    queue.skipFlag = true;
    stopAndAdvance(guildId);
  } else {
    // Quitar la siguiente deja sin destinataria al cruce preparado.
    if (pos === 2) cancelTransition(guildId, 'siguiente quitada');
    queue.songs.splice(pos - 2, 1);
    if (pos === 2) {
      closePrefetch(queue);
      maybePrefetch(guildId);
      maybeAnalyze(guildId);
    }
    persistQueues();
  }
  return removed;
}

function clearUpcoming(guildId) {
  const queue = queues.get(guildId);
  if (!queue) return 0;
  cancelTransition(guildId, 'espera vaciada');
  const removed = queue.songs.length;
  queue.songs = [];
  closePrefetch(queue);
  persistQueues();
  return removed;
}

// Marca si el canal de voz del bot se quedó sin humanos, para desconectarse.
function setChannelEmpty(guildId, empty) {
  const queue = queues.get(guildId);
  if (!queue) return;
  if (empty) {
    if (!queue.leaveTimer) {
      queue.leaveTimer = setTimeout(() => destroyQueue(guildId), EMPTY_CHANNEL_MS);
    }
  } else if (queue.leaveTimer) {
    clearTimeout(queue.leaveTimer);
    queue.leaveTimer = null;
  }
}

function destroyAll({ persist = true } = {}) {
  for (const guildId of [...queues.keys()]) destroyQueue(guildId, { persist: false });
  if (persist) persistQueues();
}

// Apagado ordenado: guarda el estado ANTES de destruir las colas.
// (destroyAll() persiste después de vaciar `queues`, lo que borraría queues.json.)
function saveAndDestroyAll() {
  persistQueues();
  destroyAll({ persist: false });
}

// --- Restauración al arrancar ---

// Restaura las colas guardadas. Reconecta y reproduce (con seek) si procede.
async function restoreQueues(client) {
  const saved = store.load(QUEUES_FILE, {});
  const maxAgeMs = settings.resumeMaxAgeH * 3600 * 1000;
  const now = Date.now();
  let restored = 0;

  for (const [guildId, data] of Object.entries(saved)) {
    if (!data.current && (!data.songs || data.songs.length === 0)) continue;
    if (maxAgeMs > 0 && data.savedAt && now - data.savedAt > maxAgeMs) {
      logger.info(`Cola de ${guildId} demasiado antigua; se descarta.`);
      continue;
    }

    const queue = getQueue(guildId);
    queue.current = data.current ?? null;
    queue.songs = data.songs ?? [];
    if (typeof data.volume === 'number') queue.volume = data.volume;
    if (data.loop) queue.loop = data.loop;
    if (typeof data.djMode === 'boolean') queue.djMode = data.djMode;
    if (data.djUserId) queue.djUserId = data.djUserId;
    if (Array.isArray(data.djPicked)) queue.djPicked = data.djPicked.slice(-djmode.PICKED_LIMIT);
    restored++;

    // Recuperar las referencias de canal aunque NO se reanude: si no, al volver
    // a guardarse se pierde voiceChannelId y en el próximo arranque ya no queda
    // canal al que reanudar (tampoco para reproducir tras un /skip o /resume).
    let channel = null;
    if (data.voiceChannelId) {
      try {
        const guild = await client.guilds.fetch(guildId).catch(() => null);
        if (guild) {
          channel = guild.channels.cache.get(data.voiceChannelId) ?? null;
          if (channel) queue.channel = channel;
          if (data.textChannelId) {
            const text = guild.channels.cache.get(data.textChannelId);
            if (text?.isTextBased?.()) queue.textChannel = text;
          }
        }
      } catch (err) {
        logger.warn(`No se pudieron recuperar los canales de ${guildId}: ${err.message}`);
      }
    }

    if (!settings.autoResume || !queue.current || !channel) continue;

    // Reconectar solo si hay al menos un humano en el canal.
    const humans = channel.members?.filter((m) => !m.user.bot).size ?? 0;
    if (humans === 0) {
      logger.info(`No hay nadie en el canal de ${guildId}; se restaura la cola sin reproducir.`);
      continue;
    }
    const seekMs = typeof data.positionMs === 'number' ? data.positionMs : 0;
    logger.info(`Reanudando cola de ${guildId} desde ${Math.round(seekMs / 1000)}s.`);
    playCurrent(guildId, seekMs);
  }

  if (restored > 0) logger.info(`Colas restauradas: ${restored}.`);
  return restored;
}

module.exports = {
  getQueue,
  getList,
  getVoiceConnection,
  enqueue,
  playNext,
  ensurePlaying,
  playCurrent,
  queues,
  destroyQueue,
  setChannelEmpty,
  destroyAll,
  saveAndDestroyAll,
  currentPositionMs,
  setQueueUpdateHandler,
  notifyUpdate,
  skip,
  jumpTo,
  setVolume,
  setLoop,
  setAutoplay,
  setDjMode,
  djFill,
  shuffle,
  removeAt,
  clearUpcoming,
  restoreQueues,
  persistQueues,
};
