const fs = require('fs');
const path = require('path');
const logger = require('./logger');

// Carga dinámicamente los comandos desde la carpeta commands/.
function loadCommands() {
  const dir = path.join(__dirname, '..', 'commands');
  const commands = new Map();

  for (const file of fs.readdirSync(dir)) {
    if (!file.endsWith('.js')) continue;
    const command = require(path.join(dir, file));
    if (!command.data || !command.execute) {
      logger.warn(`Se ignora ${file}: falta "data" o "execute".`);
      continue;
    }
    commands.set(command.data.name, command);
  }

  logger.info(`Comandos cargados: ${[...commands.keys()].join(', ')}`);
  return commands;
}

module.exports = { loadCommands };
