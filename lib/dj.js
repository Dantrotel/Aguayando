const { PermissionFlagsBits } = require('discord.js');
const store = require('./store');

// Control de acceso al rol de DJ (guardado por /settings dj en guilds.json).
// Regla acordada: solo restringe si el servidor TIENE rol de DJ configurado
// Y hay 2 o más oyentes humanos en el canal; con 1 oyente todo el mundo puede.

// Rol de DJ del servidor (o null si no está configurado).
function djRoleId(guildId) {
  return store.load('guilds', {})[guildId]?.djRoleId ?? null;
}

// Oyentes humanos de un canal de voz (ignora bots).
function countListeners(channel) {
  if (!channel?.members) return 0;
  return [...channel.members.values()].filter((m) => !m.user?.bot).length;
}

// ¿El miembro tiene el rol de DJ? Sin rol configurado se considera que sí.
function hasDjRole(member, guildId) {
  const roleId = djRoleId(guildId);
  if (!roleId) return true;
  if (!member) return false;
  // Los moderadores (Gestionar servidor) siempre pueden.
  if (member.permissions?.has?.(PermissionFlagsBits.ManageGuild)) return true;
  const roles = member.roles;
  if (roles && typeof roles.has === 'function') return roles.has(roleId);
  if (Array.isArray(roles)) return roles.includes(roleId);
  return false;
}

// Devuelve null si puede usar un comando fuerte, o el mensaje de error si no.
// `channel` es el canal de voz donde se cuentan los oyentes.
function checkDj(member, guildId, channel) {
  if (!djRoleId(guildId)) return null; // sin rol configurado: sin restricción
  if (countListeners(channel) < 2) return null; // solo 1 oyente: sin restricción
  if (hasDjRole(member, guildId)) return null;
  return '⚠️ Solo el DJ o un moderador puede usar ese comando mientras haya 2 o más oyentes.';
}

module.exports = { djRoleId, countListeners, hasDjRole, checkDj };
