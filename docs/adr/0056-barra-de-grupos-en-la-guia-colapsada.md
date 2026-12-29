# 0056 · Barra de grupos en la guía colapsada y «Suscripciones» como enlace

- Estado: aceptada
- Fecha: 2026-12-29
- Amplía: [0010](0010-seccion-en-la-guia-de-youtube-fija.md) y [0012](0012-guia-fija-solo-en-suscripciones.md) (la
  sección ya no está solo en la guía completa)
- Modifica: [0044](0044-cabecera-de-la-guia-en-tres-filas.md) (punto 3: «Suscripciones» pasa a ser un enlace)
- Modificado por: [0057](0057-panel-de-youtube-sin-fijar.md) (puntos 1 y 5, y la consecuencia sobre suscripciones)

## Contexto

YouTube muestra ahora la guía casi siempre colapsada: `ytd-mini-guide-renderer`, una barra de 72 px con cinco iconos. La
guía completa sale en el cajón de ☰ y tiene una sola `ytd-guide-section-renderer` con todo, incluidos los enlaces de «Más
de YouTube». Observado el 2026-12-29 en la página de inicio, con una ventana de 3389 px.

ChannelTree solo se pinta en la guía completa, así que fuera de suscripciones casi nunca está a la vista. Además, como va
delante de la sección de «Más de YouTube» y ahora es la única, queda la primera, por encima de los enlaces de YouTube.

## Opciones consideradas

- **Pintar una barra dentro de `ytd-mini-guide-renderer`**: se muestra y se oculta con la de YouTube, sin reglas propias.
  Depende de otro elemento de su DOM.
- **Una barra propia, fuera de la de YouTube**: no depende de ese elemento, pero hay que copiar cuándo se ve la suya
  (página, ancho, pantalla completa) y reservarle sitio.
- **Fijar la guía completa en más páginas**: el ADR 0012 ya lo descartó.

## Decisión

1. **Barra colapsada** (`ui/mini-guide.js`): `#youtube-groups-mini-guide`, dentro de `ytd-mini-guide-renderer` y tras su
   `#items`. Lleva el botón de quitar filtros y un botón por grupo de primer nivel. No lleva subgrupos, «Sin grupo»,
   crear, editar ni opciones, que siguen en la guía completa; tampoco Suscripciones, que YouTube ya tiene ahí.
2. **Cada grupo** muestra su icono sobre su color; sin icono, un círculo con las dos primeras letras de su nombre. Lleva
   el número de vídeos nuevos y se resalta también si lo seleccionado es un subgrupo o un canal suyo.
3. **Pulsar un grupo** hace lo mismo que en la guía completa (ADR 0007 y 0036).
4. **«Suscripciones»**, en la raíz de la guía completa, es un enlace con icono que quita el filtro y lleva a
   `/feed/subscriptions`. Dentro de un grupo, el rótulo sigue siendo solo texto.
5. **Posición en la guía completa**: con una sola sección, ChannelTree va siempre la primera. Con dos o más no cambia.

## Consecuencias

- Se gana: los grupos están a mano en cualquier página en la que YouTube muestre su barra colapsada.
- Se pierde: en esa barra no se llega a subgrupos, canales ni «Sin grupo».
- En suscripciones no cambia nada: la guía completa sigue fija y la colapsada, oculta (ADR 0012).
- A vigilar: si YouTube cambia `ytd-mini-guide-renderer` o su `#items`, la barra deja de verse sin afectar al resto. El
  enlace propio tiene la misma dirección que el de YouTube: quien busque el de YouTube tiene que excluirlo.
