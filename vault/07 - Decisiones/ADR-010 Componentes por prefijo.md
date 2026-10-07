---
tags: [decision, arquitectura, ui]
status: aceptada
date: 2026-10-07
---

# ADR-010 · Enrutar los componentes por el prefijo del `customId`

**Estado:** aceptada

## Contexto
El bot solo tenía un mensajero con botones: el panel de `lib/ui.js`, reconocido por el prefijo `music:`. La Fase D añadió dos componentes nuevos con estado propio —la paginación de `/queue` (`queue:0`, `queue:1`…) y el selector de resultados de `/play` (`play:select:<userId>`) — y `interactionCreate.js` seguía descartando todo lo que no fuera botón `music:*` o slash command.

Habría funcionado añadir dos `if` más en el evento, pero eso concentra el conocimiento de «quién publica qué» en un solo archivo y obliga a tocarlo con cada componente nuevo.

## Decisión
El **prefijo del `customId`** (hasta el primer `:`) dice quién atiende el componente:

1. `music` → `handleButton` de [[lib - ui]] (el panel).
2. Cualquier otro → `commands[prefijo]` con su `handleButton` (botón) o `handleSelect` (menú), si lo exporta.

`lib/commands.js` deja de ser solo el cargador de slash commands: su `Map` nombre → módulo es también el directorio de componentes. Un comando que quiera botones o menús solo tiene que exportar el manejador y publicar componentes con `customId = '<su nombre>:…'`.

## Consecuencias
**Positivas**
- Añadir un componente nuevo no toca `events/interactionCreate.js`.
- El estado de cada componente vive en su comando (`pendingSelects` en `/play`, el cálculo de páginas en `/queue`).
- Errores de manejadores centralizados: se registran y se tragan igual que los del panel.

**Negativas / a recordar**
- Los prefijos chocan con nombres de comando: un comando no puede llamarse `music`.
- El `customId` debe respetar el formato `<comando>:<acción>` (y ≤ 100 caracteres; `play:select:<userId>` cabe holgadamente).

## Alternativas descartadas
- `if` encadenados en `interactionCreate`: duplicaría el reparto y concentraría el conocimiento.
- Un único manejador global con un registro de componentes: más infraestructura de la que justifica dos componentes.

## Relacionado
`[[events - interactionCreate]]` · `[[lib - commands]]` · `[[Comandos de cola]]` · `[[Comandos de reproducción]]`
