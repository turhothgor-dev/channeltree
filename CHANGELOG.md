<!-- markdownlint-configure-file { "MD024": { "siblings_only": true } } -->

# Registro de cambios

Todos los cambios relevantes de ChannelTree se anotan en este fichero.

El formato sigue [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y el proyecto usa
[versionado semántico](https://semver.org/lang/es/).

## [1.3.2] - 2026-12-30

### Añadido

- Icono de la extensión también en PNG (32, 64 y 128 píxeles).

## [1.3.1] - 2026-12-30

### Corregido

- **Una sola fecha en la sincronización**: Opciones muestra la de la última modificación sincronizada, incluidos los
  vídeos vistos y los nuevos, en el estado y al activar en otro equipo. Antes enseñaba el último envío y la última
  recepción de los grupos y ajustes, que no cambiaban al marcar vídeos como vistos.

## [1.3.0] - 2026-12-30

### Añadido

- **Vídeos vistos y número de nuevos entre equipos**: con la sincronización activada, marcar o desmarcar un vídeo como
  visto llega a tus otros equipos, y cada grupo muestra el mismo número de vídeos nuevos en todos. Se sincronizan los más
  recientes que caben en el espacio que da Firefox.

## [1.2.0] - 2026-12-29

### Añadido

- **Grupos en el panel colapsado de YouTube**: un icono por grupo, o sus dos primeras letras si no tiene, con los vídeos
  nuevos, "Sin grupo" si hay canales sin grupo, y los botones de quitar el filtro y de opciones.
- "Suscripciones", en el panel completo, abre la página de suscripciones sin filtro.

### Cambiado

- En Suscripciones, el panel de YouTube ya no se fuerza abierto: se queda como lo tengas, y el botón ☰ funciona.
- En el panel completo nuevo de YouTube, ChannelTree va debajo de sus opciones.
- Los paneles usan los bordes redondos y el color de YouTube al pasar el ratón, en lugar del color de acento.

### Corregido

- Al elegir un grupo sin canales, YouTube cargaba vídeos sin parar. Ahora sale un aviso con un botón para editar los
  grupos.
- Los botones de ChannelTree dejaban de responder al actualizar la extensión con YouTube abierto, hasta recargar la página.
- En Suscripciones, ChannelTree salía cortada o dejaba un hueco vacío si el panel de YouTube estaba colapsado.

## [1.1.1] - 2026-12-29

### Añadido

- Icono propio de la extensión en Firefox.

### Corregido

- Los vídeos por fila ya no se sincronizan entre equipos: cada uno conserva los suyos, según su
  pantalla.

## [1.1.0] - 2026-12-02

### Añadido

- **Vídeos por fila en Suscripciones**: elige 3, 5, 8 o Automático junto a "Más recientes" o en Ajustes.

### Corregido

- Los botones de la miniatura ya no desaparecen al mostrarse la vista previa del vídeo.
- La rueda del ratón desplaza la lista de grupos o de listas en lugar de la página.

### Eliminado

- `update_url` del manifiesto y la carpeta `releases/`: la extensión se distribuye solo por AMO.

## [1.0.0] - 2026-11-24

Primera versión publicada.

### Añadido

- **Grupos de canales** en la barra lateral de YouTube: crea grupos y subgrupos con icono (66 iconos en las
  pestañas General, Medios y Deportes) y color, y asigna cada canal a uno o varios grupos.
- **Filtrado por grupo**: selecciona un grupo, un subgrupo, un canal o "Sin grupo" y en inicio, suscripciones,
  búsqueda y recomendaciones solo se ven sus vídeos. Un solo elemento seleccionado a la vez.
- **Vídeos nuevos por grupo**: cada grupo muestra en su marca de color cuántos vídeos nuevos tiene, y las
  miniaturas de los vídeos nuevos llevan la etiqueta "NUEVO" (desactivable en Ajustes). Dejan de ser nuevos al
  quitar o cambiar el filtro del grupo.
- **Filtros avanzados** por duración, antigüedad y visualizaciones, y opción de ocultar o atenuar los vídeos vistos.
- **Marcar vídeos como vistos** y **listas de reproducción** propias, también en Shorts.
- **Canales ocultos**: deja de ver los vídeos de ciertos canales en inicio, búsqueda y recomendaciones.
- **Canales sin grupo y canales inactivos**: localiza las suscripciones que aún no están en ningún grupo y los
  canales que ya no publican, con descripción de cada canal.
- **Reglas de autoasignación** por palabras clave para sugerir grupo a las suscripciones nuevas.
- **Actualización en segundo plano**: con una pestaña de YouTube abierta, suscripciones, bajas, avatares, vídeos
  nuevos y canales inactivos se ponen al día solos, sin peticiones fuera de youtube.com. Se puede desactivar.
- **Bajas automáticas**: si dejas de seguir un canal, desaparece de tus grupos y listas.
- **Página de opciones** con pestañas Grupos, Canales y Datos: editor de grupos (renombrar, mover, fusionar, ordenar
  A-Z, copiar o mover canales en bloque), buscadores, copia de seguridad (exportar e importar) y limpieza.
- **Sincronización** opcional de grupos y ajustes entre tus dispositivos con la cuenta de Firefox.
- **Menú "Opciones de visualización"** en la barra lateral con Listas, Filtros y Ajustes, color de acento
  personalizable y atajos de teclado (abrir el editor y limpiar la selección).
- **Deshacer** en las acciones que borran, sin diálogos de confirmación.
- Tema claro y oscuro, y navegación con teclado.
