# 0057 · Panel de YouTube sin fijar, ChannelTree debajo y con su mismo aspecto

- Estado: aceptada
- Fecha: 2026-12-29
- Sustituye a: [0012](0012-guia-fija-solo-en-suscripciones.md)
- Modifica: [0010](0010-seccion-en-la-guia-de-youtube-fija.md) (puntos 2 a 4: la guía ya no se fija),
  [0040](0040-color-de-acento.md) (el hover de los dos paneles deja de usar el acento) y
  [0056](0056-barra-de-grupos-en-la-guia-colapsada.md) (puntos 1 y 5, y la consecuencia sobre suscripciones)

## Contexto

En `/feed/subscriptions` forzábamos con CSS la guía completa, porque ChannelTree solo estaba ahí. Con la guía nueva de
YouTube eso falla según cómo la tenga al entrar (reproducido el 2026-12-29):

- Colapsada (`ytd-app[mini-guide-visible]`), navegando desde otra página: YouTube recorta el contenido de la guía a 72 px
  y ChannelTree sale cortada.
- Colapsada, cargando la página directamente: `ytd-guide-renderer` no existe hasta que se abre, y queda un hueco vacío.

Desde el ADR 0056, ChannelTree está también en la guía colapsada. Al pasar el ratón, YouTube usa un velo gris suave con
los extremos redondos; ChannelTree usaba el color de acento y esquinas de 10 px.

## Opciones consideradas

- **Dejar la guía como la tenga YouTube**: sin reglas nuestras sobre su DOM, y ☰ funciona en todas las páginas.
- **Corregir el recorte con más CSS**: no arregla el hueco vacío, porque no hay nada que mostrar.
- **Abrir la guía pulsando ☰ por programa**: descartado ya en el ADR 0010; depende del estado previo.

## Decisión

1. **No se fija la guía en ninguna página.** Desaparecen la clase `youtube-groups--guide-pinned`, sus reglas y el
   bloqueo de ☰.
2. **Guía completa con una sola sección**: ChannelTree va justo después. Con dos o más no cambia.
3. **Guía colapsada**: bajo los grupos van «Sin grupo», si hay suscripciones sin grupo, y el botón ⚙ del menú de
   opciones, siempre a la vista. La barra se pinta aunque no haya grupos.
4. **Aspecto en los dos paneles**: `border-radius: 9999px` y, al pasar el ratón, el velo de YouTube (negro al 5 % en claro,
   blanco al 10 % en oscuro; el doble en los botones que ya tienen fondo) con su transición, sin cambiar el color del
   texto. El color de acento sigue en el resto de la extensión y en los números de vídeos nuevos.

## Consecuencias

- Se gana: ChannelTree no sale cortada ni deja huecos, y dependemos de menos elementos de YouTube.
- Se pierde: en suscripciones, con la guía colapsada, hay que pulsar ☰ para llegar a subgrupos y canales. El acento
  elegido por la persona ya no se ve al pasar el ratón por los paneles.
- A vigilar: los valores del velo están copiados de YouTube; si los cambia, habrá que ajustarlos.
