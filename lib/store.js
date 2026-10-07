const fs = require('fs');
const path = require('path');
const logger = require('./logger');
const { settings } = require('../config');

// Directorio de datos (configurable con DATA_DIR).
const DATA_DIR = path.isAbsolute(settings.dataDir) ? settings.dataDir : path.join(__dirname, '..', settings.dataDir);

// Cache en memoria: nombre de archivo -> objeto.
const cache = new Map();
// Escritores pendientes (debounced): nombre de archivo -> timeout.
const pending = new Map();

const DEBOUNCE_MS = 1000;

function ensureDir() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
}

function filePath(name) {
  return path.join(DATA_DIR, `${name}.json`);
}

// Escribe de forma atómica: primero a un temporal, luego rename.
function writeJsonAtomic(name, data) {
  ensureDir();
  const finalPath = filePath(name);
  const tmpPath = `${finalPath}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2));
  fs.renameSync(tmpPath, finalPath);
}

// Lee un JSON; si no existe o está corrupto, devuelve el fallback.
function readJson(name, fallback) {
  try {
    const raw = fs.readFileSync(filePath(name), 'utf8');
    return JSON.parse(raw);
  } catch (err) {
    if (err.code !== 'ENOENT') {
      logger.warn(`⚠️ No se pudo leer ${name}.json (${err.message}); se usa el valor por defecto.`);
    }
    return fallback;
  }
}

// Carga un archivo en la caché (o lo inicializa con el fallback).
function load(name, fallback = {}) {
  if (!cache.has(name)) cache.set(name, readJson(name, fallback));
  return cache.get(name);
}

// Marca un archivo para guardarse (debounced).
function save(name) {
  if (pending.has(name)) clearTimeout(pending.get(name));
  const timer = setTimeout(() => {
    pending.delete(name);
    flush(name);
  }, DEBOUNCE_MS);
  pending.set(name, timer);
}

// Guarda inmediatamente un archivo desde la caché.
function flush(name) {
  if (!cache.has(name)) return;
  if (pending.has(name)) {
    clearTimeout(pending.get(name));
    pending.delete(name);
  }
  try {
    writeJsonAtomic(name, cache.get(name));
  } catch (err) {
    logger.error(`Error guardando ${name}.json:`, err.message);
  }
}

// Vuelca todos los archivos pendientes (para el apagado ordenado).
function flushAll() {
  for (const name of cache.keys()) flush(name);
}

module.exports = {
  DATA_DIR,
  load,
  save,
  flush,
  flushAll,
  readJson,
  writeJsonAtomic,
};
