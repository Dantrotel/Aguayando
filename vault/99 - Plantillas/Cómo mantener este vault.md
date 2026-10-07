---
tags: [meta, plantilla]
aliases: [Mantenimiento del vault, Convenciones]
updated: 2026-10-07
---

# Cómo mantener este vault

## Cómo abrirlo
Obsidian → **Open folder as vault** → carpeta `vault/` del proyecto. Es Markdown estándar con enlaces `[[wikilink]]`, frontmatter YAML, *callouts* (`> [!note]`) y diagramas **Mermaid**; se lee también en cualquier editor o en GitHub (los wikilinks se ven como texto).

## Estructura
```
vault/
├─ 00 - Inicio.md            ← índice (MOC)
├─ 01 - Visión general/      qué es, stack, puesta en marcha
├─ 02 - Arquitectura/        diagramas y flujos
├─ 03 - Módulos/             una nota por archivo de código
├─ 04 - Comandos/            referencia por grupos
├─ 05 - Datos y configuración/
├─ 06 - Operaciones/         desarrollo, CI, despliegue, problemas
├─ 07 - Decisiones/          ADR-NNN
├─ 08 - Proyecto/            historial, roadmap, deuda, glosario, sesiones/
└─ 99 - Plantillas/
```

## Convenciones
- **Nombres únicos.** Obsidian resuelve `[[Nombre]]` por nombre de nota sin carpeta; no repitas nombres. Los módulos usan `lib - player`, `events - interactionCreate`…
- **Frontmatter** en cada nota: `tags`, `updated` (fecha de la última revisión) y, si procede, `file`, `status`, `date`.
- **Enlaza** todo lo relacionado; cada nota termina con una línea «Ver / Relacionado».
- **No uses números de línea** del código (se quedan viejos): cita funciones y archivos.
- **Distingue** siempre lo *verificado en vivo* de lo *solo probado con tests*.
- Los **ADR no se borran**: si cambian, se marcan «sustituida» y se crea uno nuevo.
- Idioma: **español**.

## Cuándo actualizar qué
| Cambias… | Actualiza… |
|---|---|
| Un archivo de `lib/`, `config.js` o `index.js` | Su nota en `03 - Módulos` y, si cambia el flujo, `02 - Arquitectura` |
| Un comando (añadir, quitar, cambiar opciones) | `04 - Comandos`, [[Referencia de comandos]] y el recuento de [[00 - Inicio]] |
| Una variable de entorno | [[Variables de entorno]] y [[config]] |
| El formato de `.data/` | [[Archivos de datos]] |
| Tomas una decisión de diseño | Nuevo ADR en `07 - Decisiones` (usa [[Plantilla ADR]]) |
| Encuentras o arreglas un fallo | [[Deuda técnica]] y [[Historial de fases]] |
| Terminas una sesión | Nota en `Sesiones/` ([[Plantilla de sesión]]), [[Roadmap]] y **`MEMORY.md`** |

## Relación con `MEMORY.md`
`MEMORY.md` (raíz del repo, **máx. 60 líneas**) es el resumen operativo que se lee al empezar: estado, decisiones, gotchas, deuda y siguiente paso. El vault es el detalle. Ante duda, `MEMORY.md` manda por brevedad y el vault por precisión. Ambos se actualizan juntos.

## Comprobación rápida de enlaces rotos
Desde la raíz del proyecto (PowerShell), lista los `[[enlaces]]` que no apuntan a ninguna nota:
```powershell
$notas = Get-ChildItem vault -Recurse -Filter *.md | ForEach-Object { $_.BaseName }
Get-ChildItem vault -Recurse -Filter *.md | Where-Object { $_.FullName -notmatch 'Plantillas' } | ForEach-Object {
  $f = $_.Name
  [regex]::Matches((Get-Content $_.FullName -Raw -Encoding UTF8), '\[\[([^\]|#]+)') | ForEach-Object {
    $t = $_.Groups[1].Value.Trim()
    if ($notas -notcontains $t) { "$f -> $t" }
  }
}
```
Salida vacía = todo bien. Se salta `99 - Plantillas` porque ahí hay ejemplos de enlaces a propósito. En Obsidian también sirve el panel **Enlaces sin resolver**.

Volver a [[00 - Inicio]].
