---
tags: [vision, guia]
updated: 2026-10-07
---

# Puesta en marcha

## 1. Requisitos
- **Node.js ≥ 22.12** (`node --version`).
- **yt-dlp** y **FFmpeg** en el `PATH`.
  - En Windows: `winget install Gyan.FFmpeg` y `winget install yt-dlp.yt-dlp`. Cierra y reabre la terminal.
  - Verifica: `yt-dlp --version` y `ffmpeg -version`.

## 2. Crear la aplicación en Discord
1. <https://discord.com/developers/applications> → *New Application*.
2. Pestaña **Bot** → crea el bot y copia el **Token**.
3. Pestaña **OAuth2 → URL Generator**: scopes `bot` y `applications.commands`.
4. Permisos: *Connect*, *Speak*, *View Channels*, *Send Messages*, *Use Slash Commands*.
5. Abre la URL generada e invita el bot a tu servidor.
6. En **General Information** copia el **Application ID** (será `CLIENT_ID`).

## 3. Configurar
```bash
npm install
cp .env.example .env     # en Windows: copy .env.example .env
```
Edita `.env` con `DISCORD_TOKEN` y `CLIENT_ID`. El resto es opcional → [[Variables de entorno]].

## 4. Registrar los comandos
```bash
npm run deploy
```
Obligatorio la primera vez y **cada vez que se añade o quita un comando** (ver [[deploy-commands]]).

## 5. Arrancar
```bash
npm start
```
Salida esperada:
```
[INFO] Comandos cargados: autoplay, clear, fav, ...
[INFO] Bot conectado como <nombre>#<tag>
```

## 6. Detener
Usa **Ctrl+C** en la terminal. Es el único método en Windows que ejecuta el apagado ordenado y guarda la cola al instante → [[ADR-009 Apagado que guarda antes de destruir]].

## Si algo falla
Ver [[Solución de problemas]]. Los motivos más comunes: `PATH` sin yt-dlp/FFmpeg, token mal copiado, comandos sin registrar o una segunda instancia abierta ([[ADR-007 Candado de instancia única]]).

Siguiente: [[Mapa de módulos]] · [[Ejecución y despliegue]]
