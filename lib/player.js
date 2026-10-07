const {
  AudioPlayerStatus,
  VoiceConnectionStatus,
  createAudioPlayer,
  joinVoiceChannel,
  getVoiceConnection,
  entersState,
  NoSubscriberBehavior,
} = require('@discordjs/voice');
const logger = require('./logger');
const ytdlp = require('./ytdlp');
const store = require('./store');
const { countListeners } = require('./dj');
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

// --- Ciclo de vida del estado ---

function destroyQueue(guildId, { persist = true } = {}) {
  const queue = queues.get(guildId);
  if (!queue) return;
  // Borrar del mapa primero evita recursión al disparar VoiceConnectionStatus.Destroyed.
  queues.delete(guildId);
  clearTimers(queue);
  killProcesses(queue);
  closePrefetch(queue);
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
      skipVotes: new Set(), // userId de quien ha votado saltar la actual
      loop: saved.loop ?? 'off', // 'off' | 'track' | 'queue'
      volume: saved.volume ?? 1, // 0..2
      autoplay: saved.autoplay ?? false, // encolar relacionadas al terminar
      positionBaseMs: 0, // desde dónde empezó el stream actual (seek)
      restart: null, // { seekMs }: reiniciar la pista actual en vez de avanzar (cambio de volumen)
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
  queue.skipVotes?.clear(); // cambia la pista: los votos de saltar caducan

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

  if (queue.current && queue.channel) {
    playCurrent(guildId);
    return;
  }

  // Cola vacía: si el autoplay está activo, intenta encolar relacionadas.
  if (queue.autoplay && current && !skipFlag) {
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

  const built = ytdlp.resourceFromOpened(opened, { volume: queue.volume, seekMs });
  queue.procs = built.procs;
  queue.resource = built.resource;

  if (queue.history[queue.history.length - 1]?.url !== song.url) {
    queue.history.push({ title: song.title, url: song.url, duration: song.duration, requestedBy: song.requestedBy });
    if (queue.history.length > HISTORY_LIMIT) queue.history.shift();
    persistHistory(guildId);
  }
  logger.info('Reproduciendo:', song.title);
  queue.player.play(built.resource);
  queue.positionBaseMs = seekMs;
  queue.failStreak = 0; // la racha de fallos es de pistas CONSECUTIVAS
  notifyUpdate(guildId);
  startPositionTicker(guildId);
  persistQueues();

  // Precargar la siguiente mientras suena esta.
  maybePrefetch(guildId);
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
  persistQueues();
  return { ok: true, position: queue.songs.length + 1 };
}

// Inserta justo después de la actual. Devuelve false si la cola está llena.
function playNext(guildId, song) {
  const queue = getQueue(guildId);
  if (!queue.current) {
    queue.current = song;
    return true;
  }
  if (queue.songs.length >= settings.maxQueueSize) return false;
  queue.songs.unshift(song);
  closePrefetch(queue);
  maybePrefetch(guildId);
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

// Votos para saltar la actual. Con menos de 3 oyentes se salta directamente;
// con 3 o más hace falta mayoría (piso de 2 votos). `channel` es el canal del
// usuario, por si la cola estaba detenida y hay que arrancar la siguiente.
// Devuelve { skipped, votes?, needed?, reason? }.
function registerSkipVote(guildId, userId, channel) {
  const queue = queues.get(guildId);
  if (!queue) return { skipped: false, reason: 'no-queue' };

  const inBotChannel = queue.channel?.members?.has(userId) ?? false;
  const listeners = countListeners(queue.channel);

  // Hay que estar en el canal del bot (si está conectado) para contar.
  if (queue.channel && !inBotChannel) return { skipped: false, reason: 'wrong-channel' };

  if (listeners < 3) {
    skip(guildId, channel);
    return { skipped: true, votes: 0, needed: 0 };
  }

  const needed = Math.floor(listeners / 2) + 1;
  queue.skipVotes.add(userId);
  const votes = queue.skipVotes.size;
  if (votes >= needed) {
    queue.skipVotes.clear();
    skip(guildId, channel);
    return { skipped: true, votes, needed };
  }
  return { skipped: false, votes, needed };
}

// Salta la canción actual. `channel` (opcional) es el canal de voz del usuario,
// por si la cola estaba detenida y hay que conectar para reproducir la siguiente.
function skip(guildId, channel) {
  const queue = queues.get(guildId);
  if (!queue) return;
  if (channel) queue.channel = channel;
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

function shuffle(guildId) {
  const queue = queues.get(guildId);
  if (!queue || queue.songs.length < 2) return false;
  for (let i = queue.songs.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [queue.songs[i], queue.songs[j]] = [queue.songs[j], queue.songs[i]];
  }
  closePrefetch(queue);
  maybePrefetch(guildId);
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
    queue.restart = null;
    queue.skipFlag = true;
    stopAndAdvance(guildId);
  } else {
    queue.songs.splice(pos - 2, 1);
    if (pos === 2) {
      closePrefetch(queue);
      maybePrefetch(guildId);
    }
    persistQueues();
  }
  return removed;
}

function clearUpcoming(guildId) {
  const queue = queues.get(guildId);
  if (!queue) return 0;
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
  registerSkipVote,
  jumpTo,
  setVolume,
  setLoop,
  setAutoplay,
  shuffle,
  removeAt,
  clearUpcoming,
  restoreQueues,
  persistQueues,
};
