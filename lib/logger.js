// Logger simple con niveles y timestamps.
// Con DEBUG=true en .env se habilitan los mensajes de depuración.
const DEBUG = String(process.env.DEBUG).toLowerCase() === 'true';

function ts() {
  return new Date().toISOString();
}

function info(...args) {
  console.log(ts(), '[INFO]', ...args);
}

function warn(...args) {
  console.warn(ts(), '[WARN]', ...args);
}

function error(...args) {
  console.error(ts(), '[ERROR]', ...args);
}

function debug(...args) {
  if (DEBUG) console.log(ts(), '[DEBUG]', ...args);
}

module.exports = { info, warn, error, debug, DEBUG };
