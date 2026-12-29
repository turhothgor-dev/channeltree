# 0051 · Vídeos por fila en suscripciones con las variables de la cuadrícula de YouTube

- Estado: aceptada
- Fecha: 2026-12-01
- Modificado por: [0052](0052-selector-de-videos-por-fila-en-el-feed.md) (selector también en el feed),
  [0055](0055-videos-por-fila-propio-de-cada-equipo.md) (los vídeos por fila no se sincronizan)

## Contexto

En `/feed/subscriptions` YouTube decide cuántos vídeos caben por fila según el ancho de la ventana. Se pide que la
persona pueda elegir 3, 5 u 8, que la elección se guarde y que se aplique al cargar y al navegar dentro de YouTube (SPA).

Restricciones: scripts clásicos sin bundler; los ajustes viven en `youtubeSettings` (ADR 0003) y se replican con
`storage.sync` si la persona lo activa (ADR 0028); hasta ahora la extensión solo cambia el layout de YouTube con
la guía fija (ADR 0010 y 0012), que usa una clase en `<html>` y reglas CSS bajo ella. YouTube pinta la cuadrícula con
`ytd-rich-grid-renderer`, que lleva en su `style` en línea `--ytd-rich-grid-items-per-row` y la recalcula al
redimensionar; según la versión, los vídeos van en filas `ytd-rich-grid-row` o directamente en `#contents`.

## Decisión

- Nuevo campo opcional de ajustes `videosPerRow`: `0` (automático, lo decide YouTube; por defecto), `3`, `5` u `8`.
  No sube `version` (ADR 0003). Viaja en la copia y en la réplica como el resto de ajustes.
- Un componente `ui/grid-layout.js` pone el atributo `data-youtube-groups-videos-per-row="N"` en `<html>` solo
  en suscripciones y con un valor distinto de `0`, y lo quita en el resto; se sincroniza al arrancar, al leer o
  cambiar los ajustes, en `yt-navigate-start` (con la ruta de destino), `yt-navigate-finish`, `popstate` y si el
  observer ve otra ruta, como la guía fija.
- `ui/grid-layout.css`, con todas sus reglas bajo ese atributo, fija `--ytd-rich-grid-items-per-row` con
  `!important` (gana al `style` en línea de YouTube sin tocarlo), aplana las filas (`ytd-rich-grid-row` y su
  `#contents` con `display: contents`) y anula el margen de primera columna que YouTube calcula con su propio número.
- El selector va en la pestaña Ajustes del menú de opciones (engranaje de la sección de la guía, siempre visible
  en suscripciones), junto a los demás ajustes.

## Alternativas descartadas

- Control propio insertado en la cabecera del feed de suscripciones: un punto de inserción más en el DOM de YouTube,
  que cambia a menudo, y un segundo sitio de ajustes además del menú. Nota (2026-12-02): revisada en el ADR 0052.
- Escribir `--ytd-rich-grid-items-per-row` en el `style` de `ytd-rich-grid-renderer` desde JS: YouTube lo reescribe
  al redimensionar y habría que vigilarlo con el observer.
- Por defecto 3, 5 u 8: cambiaría el aspecto del feed a quien no toque nada.
- Guardarlo por dispositivo (fuera de `youtubeSettings`): exige una clave o excepción nueva en la réplica; se acepta
  que dos dispositivos con la sincronización activa compartan el valor.

## Consecuencias

- Se gana: la elección se aplica sin parpadeo al navegar (el atributo se pone en `yt-navigate-start`) y sin pelear con
  los recálculos de YouTube; quien no la toca ve YouTube como siempre.
- Se pierde: con 8 por fila en ventanas estrechas las miniaturas quedan pequeñas; no se adapta al ancho.
- A vigilar: depende de nombres internos de YouTube (`ytd-rich-grid-renderer`, `ytd-rich-grid-row`,
  `--ytd-rich-grid-items-per-row`, `is-in-first-column`). Si cambian, el ajuste deja de tener efecto, pero no rompe la
  página: las reglas solo existen bajo el atributo. La estantería de Shorts del feed queda como la pinta YouTube.
