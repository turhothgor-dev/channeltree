# 0053 · Columna de botones anclada a la tarjeta, por encima de la vista previa de YouTube

- Estado: aceptada
- Fecha: 2026-12-02

## Contexto

Los botones de las tarjetas de vídeo («+G», visto y lista) forman una columna superpuesta arriba a la izquierda de la
miniatura. Hoy la columna es hija de la propia miniatura (`ytd-thumbnail` o `yt-thumbnail-view-model`, que en las
tarjetas nuevas va dentro del enlace del vídeo) con `z-index: 2`. Al pasar el ratón por un vídeo, YouTube arranca la
vista previa en línea (`ytd-video-preview` u otro reproductor superpuesto) y la columna queda tapada: no da tiempo a
pulsarla.

Mientras la columna sea descendiente de la miniatura, pasar el ratón por ella cuenta para YouTube como pasar por la
miniatura (no se cancela la vista previa) y su `z-index` solo compite dentro del contexto de apilamiento de la
miniatura. Si YouTube vuelve a pintar la miniatura al arrancar la vista previa, la columna desaparece hasta el
siguiente procesado.

## Decisión

- La columna pasa a ser hija de la **tarjeta** (`VIDEO_CARD_SELECTOR`), fuera de la miniatura y de su enlace, con
  `position: absolute` en la esquina superior izquierda (la miniatura es el primer elemento de la tarjeta en todas las
  maquetas con botones: inicio, suscripciones, búsqueda y recomendaciones de `/watch`). La tarjeta lleva el atributo
  `data-youtube-groups-actions-host` (`position: relative`), que sustituye a `data-youtube-groups-thumb-host`.
- La columna detiene la propagación de los eventos de paso del ratón (`mouseover`, `mouseout`, `mousemove`,
  `pointerover`, `pointerout`, `pointermove`), para que los manejadores delegados de YouTube no la traten como la
  miniatura. `mouseenter`/`mouseleave` los calcula el navegador: al pasar de la miniatura a la columna, la miniatura
  recibe `mouseleave`.
- Su `z-index` se fija por encima del de la vista previa y por debajo del de la cabecera de YouTube
  (`#masthead-container`), con los valores medidos en Firefox y anotados en el plan
  `docs/plans/2026-12-02-botones-miniatura-y-scroll-de-grupos.md`: vista previa P = `auto` (sin `z-index` propio),
  cabecera M = 2020 y columna Z = 100. Estos valores quedan como histórico: no bastan (ver el punto siguiente).
- La vista previa (`ytd-video-preview`) se pinta en la capa superior del navegador (top layer), por encima de cualquier
  `z-index`; en Firefox, `elementsFromPoint` sobre la columna devolvía primero su `video`. Por eso, mientras está activa
  (visible y con tamaño) sobre una tarjeta con columna, el **mismo nodo** de la columna se mueve como último hijo de
  `ytd-video-preview` con la clase `youtube-groups__card-actions--in-preview`, y vuelve a su tarjeta al ocultarse la
  vista previa o pasar a otra tarjeta. Vuelve de inmediato aunque haya un desplegable abierto (vive en `document.body` y sigue usable); al cerrar uno se recalcula el estado. Si la vista
  previa es `position: static`, lleva `data-youtube-groups-preview-host` (`position: relative`) mientras alberga la
  columna. Se detecta con un `MutationObserver` de atributos de la vista previa y un `mouseover` del documento en
  captura, ambos limitados a una comprobación por frame.

## Alternativas descartadas

- Solo subir el `z-index` dentro de la miniatura: depende de que ningún antecesor de la miniatura cree un contexto de
  apilamiento, no evita que la vista previa arranque al pasar por los botones y no sobrevive a un repintado de la
  miniatura.
- Capa flotante en `document.body` a la que se mueve la columna al pasar por la tarjeta: gana siempre en apilamiento,
  pero saca los botones de la tarjeta y rompe las búsquedas por tarjeta (`card.querySelector` en `ui/watched.js` y
  `ui/cards.js`), además de exigir recolocarla al desplazar.
- Desactivar la vista previa (globalmente o en las tarjetas con botones): cambia el comportamiento de YouTube para
  quien no lo ha pedido.
- Bloquear los eventos de entrada en la miniatura desde `window` en captura: equivale a desactivar la vista previa.

## Consecuencias

- Se gana: los botones se pueden pulsar con la vista previa en marcha; llevar el ratón de la miniatura a la columna
  cancela la vista previa pendiente; un repintado de la miniatura ya no se lleva la columna.
- Se pierde: la columna ya no está dentro del enlace (el escudo de clics se mantiene igual) y su posición depende de
  que la miniatura sea el primer elemento de la tarjeta.
- A vigilar: el `z-index` depende de valores internos de YouTube (vista previa y cabecera). Si YouTube mete la tarjeta
  en un contexto de apilamiento propio por debajo de la vista previa, habrá que revisar esta decisión (la alternativa
  sería la capa flotante). La marca «Nuevo» sigue dentro de la miniatura y la vista previa la tapa; es informativa.
