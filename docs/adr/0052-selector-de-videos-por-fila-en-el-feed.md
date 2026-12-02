# 0052 · Selector de vídeos por fila en el propio feed de suscripciones

- Estado: aceptada
- Fecha: 2026-12-02
- Modifica: [0051](0051-videos-por-fila-en-suscripciones.md) (dónde se elige el valor; el ajuste y cómo se aplica no
  cambian)

## Contexto

El ADR 0051 puso el selector «Vídeos por fila en Suscripciones» solo en la pestaña Ajustes del menú de opciones
(engranaje de la sección ChannelTree de la guía) y descartó un control en el propio feed. Al usarlo, la persona lo
encuentra poco práctico: es un ajuste que se prueba mirando la cuadrícula, y para cambiarlo hay que abrir el menú, ir a
la pestaña Ajustes, elegir y cerrar. Se pide tenerlo a la vista en `/feed/subscriptions`.

Restricciones: scripts clásicos sin bundler; el DOM de YouTube se re-renderiza y es una SPA (`yt-navigate-start`,
`yt-navigate-finish`, `popstate`); YouTube guarda páginas anteriores como `ytd-browse[hidden]`; `ui/grid-layout.js`
ya sabe cuándo se está en suscripciones y recibe cada lote del `MutationObserver` y cada cambio de ajustes.

## Decisión

- `ui/grid-layout.js` (`ctx.grid`) pinta además una barra propia, `#youtube-groups-grid-bar`, con el texto «Vídeos por
  fila» y cuatro botones segmentados (`role="group"`, `aria-pressed`): Automático, 3, 5 y 8. No es un componente nuevo:
  comparte con el atributo de `<html>` la decisión de página, la navegación y el observer.
- Punto de inserción: **hermano anterior** de `ytd-rich-grid-renderer` dentro de
  `ytd-browse[page-subtype="subscriptions"]:not([hidden])`, no dentro del renderer. Así no la borra un re-render de los
  hijos de la cuadrícula y las reglas de `ui/grid-layout.css` sobre la cuadrícula no la afectan.
- Revisión (2026-12-02, tras probarlo en Firefox): la persona prefiere el selector junto al título de la sección. La
  barra se inserta ahora en el `h2` de `ytd-rich-section-renderer ytd-shelf-renderer #title-container`, justo después de
  `#title-text`, buscado por estructura y no por texto (que cambia con el idioma). Si no hay cabecera, se usa el punto
  anterior (hermano anterior de `ytd-rich-grid-renderer`) como respaldo, y la barra pasa al título cuando aparece. Al
  vivir en contenido que YouTube repinta, `sync()` y `noteMutations()` la recolocan; el CSS anula lo que hereda del
  título (tamaño, peso, interlineado, mayúsculas) y la barra no se encoge.
- Solo existe en suscripciones y con los ajustes leídos; se quita al salir (en `yt-navigate-start` con la ruta de
  destino, como el atributo). Si YouTube la saca de su sitio o cambia la cuadrícula, una comprobación como mucho por
  frame (desde `noteMutations`, solo en suscripciones) la vuelve a colocar; nunca hay dos.
- Pulsar un botón guarda `videosPerRow` con `YouTubeGroupsSettings.updateSettings`, el mismo ajuste de ADR 0051. El
  atributo de `<html>` y el selector del menú se actualizan por la vía que ya existe (`storage.onChanged` →
  `ctx.grid.sync()` y `ctx.panel.applyStoredSettings`); la barra refleja los cambios de otras pestañas o del menú en
  cada `sync()`. Si guardar falla, vuelve al valor anterior y avisa con `ctx.toast`.
- Se **mantiene** el selector del menú de Ajustes: es el sitio donde están todos los ajustes, sigue funcionando si
  YouTube cambia el DOM del feed y la barra deja de aparecer, y no cuesta nada (ya existe y está probado). La copia
  y la sincronización no dependen de dónde esté el control: guardan `youtubeSettings` en cualquier caso.
- Estilos en `ui/grid-layout.css`, siempre bajo `.youtube-groups__grid-bar` (elemento propio); las reglas sobre
  elementos de YouTube siguen todas bajo `html[data-youtube-groups-videos-per-row]`. Los botones reutilizan
  `youtube-groups__text-button--small` (ADR 0046) y el pulsado usa el acento (ADR 0040).

## Alternativas descartadas

- Quitar el selector del menú: deja el ajuste inalcanzable si el punto de inserción deja de existir.
- Insertar la barra dentro de `ytd-rich-grid-renderer` (en su `#header` o antes de `#contents`): YouTube rehace esos
  hijos y, con la guía fija, `#header` lleva reglas de posición propias (ADR 0010).
- Un botón flotante fijo en la ventana: no está «en el feed», tapa vídeos y habría que esconderlo en pantalla
  completa.
- Un `<select>`: ocupa lo mismo y obliga a dos clics; con cuatro valores, los botones dejan ver el valor y cambiarlo
  con uno.
- Un componente `ui/` nuevo: duplicaría la detección de página y de navegación de `ui/grid-layout.js`.

## Consecuencias

- Se gana: el ajuste se cambia mirando la cuadrícula, con un clic, y el resultado se ve al momento.
- Se pierde: un punto más de inserción en el DOM de YouTube y una barra visible en suscripciones también para quien no
  usa el ajuste (con Automático marcado).
- A vigilar: depende de `ytd-browse[page-subtype="subscriptions"]` y de `ytd-rich-grid-renderer`. Si cambian, la barra
  no aparece pero la página no se rompe y el ajuste sigue en el menú. La vista de lista de suscripciones (sin
  `ytd-rich-grid-renderer`) no muestra la barra.
