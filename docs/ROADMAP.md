# Roadmap de channeltree

Qué se va a construir, a corto y a largo plazo. De cada punto sale un plan de `docs/plans/` (o un hito de varios), que
anota aquí su nombre junto al punto; el estado del trabajo está en el plan. Cambiar el roadmap también se hace con un
plan. Cómo es el sistema está en `docs/ARCHITECTURE.md`.

Cada punto es una funcionalidad, en el orden previsto (puede llevar fecha de entrega). Los puntos se cambian o se
amplían solo con un plan de roadmap, y nunca se borran: al cerrar el trabajo se marcan, sin quitar su texto,
«**Implementado** (AAAA-MM-DD). Planes: `AAAA-MM-DD-<tema>`» o «**No se hará** (AAAA-MM-DD): motivo».

## Contexto

ChannelTree es una extensión de Firefox para quien sigue muchos canales de YouTube y quiere organizarlos en grupos y
subgrupos. Está publicada en addons.mozilla.org. Lo que hace hasta la versión 1.1.0 (detalle en `CHANGELOG.md`):

- Grupos y subgrupos de canales en la barra lateral de YouTube, con icono y color, y filtro de vídeos por grupo,
  subgrupo, canal o «Sin grupo».
- Recuento de vídeos nuevos por grupo y filtros por duración, antigüedad y visualizaciones.
- Vídeos marcados como vistos, listas de reproducción propias y canales ocultos.
- Página de opciones con editor de grupos, canales sin grupo e inactivos, reglas por palabras clave, copia de seguridad
  y limpieza.
- Actualización en segundo plano, bajas automáticas y sincronización opcional entre dispositivos.
- Selector de vídeos por fila en Suscripciones.

Alcance:

- Solo Firefox para escritorio y solo `www.youtube.com`.
- Sin servidor propio, sin enviar datos a terceros y sin la API de datos de YouTube.
- Las listas y los vídeos vistos son de la extensión: no cambian la cuenta de YouTube.

Los ADR citan «Fase N» y «ROADMAP 6-N»: son puntos de un roadmap anterior que no se conserva. Lo que se decidió en
cada uno está en su ADR.

## Corto plazo

- **Iconos de la extensión en el manifiesto**: declarar `icons` en `manifest.json`, para que la extensión tenga icono
  propio en Firefox. **Implementado** (2026-12-29). Planes: `2026-12-29-iconos-manifiesto`
- **Panel colapsado de YouTube**: mostrar los grupos también cuando YouTube colapsa su panel lateral, y abrir
  Suscripciones desde ChannelTree. **Implementado** (2026-12-29). Planes: `2026-12-29-guia-colapsada`
- **Panel de YouTube en Suscripciones**: dejar el panel como lo tenga YouTube, con ChannelTree debajo de sus opciones y con
  su mismo aspecto, y completar el panel colapsado con «Sin grupo» y las opciones. **Implementado** (2026-12-29). Planes:
  `2026-12-29-panel-en-suscripciones`
- **Grupo sin canales**: avisar, en lugar de dejar a YouTube cargando vídeos sin parar, cuando el grupo elegido no tiene
  canales. **Implementado** (2026-12-29). Planes: `2026-12-29-grupo-sin-canales`
- **Vistos y contador de nuevos entre equipos**: sincronizar los vídeos vistos y el número de vídeos nuevos de cada grupo,
  con la sincronización que ya existe. **Implementado** (2026-12-29). Planes: `2026-12-29-sincronizar-vistos-y-nuevos`
- **Terminar la adopción del estándar**: decidir si los ficheros del kit se versionan, corregir lo que `AGENTS.md` cita y
  ya no es cierto y archivar los planes cerrados. Informe en el plan `2026-12-29-adoptar-estandar`.

## Largo plazo

- **Soporte de Chrome**: publicar también en la Chrome Web Store con una sola base de código y un manifiesto generado al
  empaquetar. Diseño propuesto en el [ADR 0049](adr/0049-soporte-de-chrome-con-base-comun.md).
- **Gestionar las listas de reproducción de la cuenta de YouTube**. **No se hará** (2026-11-14): exige la API de datos de
  YouTube con OAuth; la extensión tiene listas propias
  ([ADR 0004](adr/0004-formato-almacenamiento-listas.md)).
- **Contador exacto de vídeos nuevos por RSS**. **No se hará** (2026-11-18): exige una petición por canal y su
  identificador interno; el recuento es aproximado
  ([ADR 0019](adr/0019-videos-nuevos-por-grupo-aproximados.md) y
  [ADR 0042](adr/0042-actualizacion-en-segundo-plano-desde-youtube.md)).
- **Reproducir un grupo entero**. **No se hará** (2026-11-22): se implementó y se retiró
  ([ADR 0027](adr/0027-reproducir-un-grupo-con-lo-observado.md) y
  [ADR 0032](adr/0032-ajustes-en-el-menu-y-sin-reproducir-grupo.md)).
- **Autodistribución con actualizaciones desde GitHub**. **No se hará** (2026-12-02): la extensión se distribuye por AMO
  ([ADR 0054](adr/0054-autodistribucion-con-actualizaciones-desde-github.md)).
