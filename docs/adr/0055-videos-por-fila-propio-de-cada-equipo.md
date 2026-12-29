# 0055 · Los vídeos por fila son de cada equipo y no se sincronizan

- Estado: aceptada
- Fecha: 2026-12-29
- Modifica: [0028](0028-sincronizacion-con-storage-sync.md) (punto 1: qué ajustes se sincronizan; puntos 7 y 9: con qué
  hash se compara la réplica recibida) y [0051](0051-videos-por-fila-en-suscripciones.md) (el valor ya no viaja en la
  réplica; la alternativa descartada «Guardarlo por dispositivo» se acepta como excepción en la réplica)

## Contexto

El ADR 0051 guardó `videosPerRow` en `youtubeSettings` y aceptó que los dispositivos con la sincronización activa
compartieran el valor. En la práctica molesta: el número cómodo depende de la pantalla (16:9 o 21:9, resolución), y
elegir 8 en un monitor ancho deja miniaturas diminutas en un portátil.

Restricciones:

- La réplica se decide por el hash del texto canónico (ADR 0028). Quitar un campo cambia el hash aunque la persona no
  haya cambiado nada: al actualizar, un equipo con datos viejos los marcaría como cambio local reciente y podría
  escribirlos encima de una réplica más nueva de otro equipo.
- Conviven versiones: habrá réplicas escritas por la 1.1.0, con el campo, y equipos que tarden en actualizarse.
- Una réplica con otra `version` se trata como no válida y se sobrescribe (ADR 0028, punto 11).

## Opciones consideradas

- **Dejarlo en `youtubeSettings` y excluirlo de la réplica**: no cambia la interfaz de ajustes ni el almacenamiento;
  exige tratar el cambio de hash al actualizar.
- **Clave aparte en `storage.local`**: separa del todo lo local, pero toca los dos selectores, la lectura de ajustes y
  la copia, y obliga a migrar el valor guardado. El cambio de hash habría que tratarlo igual.
- **Sincronizar un valor por resolución de pantalla**: cada equipo tendría el suyo sin excepción en la réplica, pero hay
  que definir qué es «la misma pantalla» (varios monitores, zoom) y guardar un mapa que crece.
- **Subir la `version` de la réplica**: los equipos en 1.1.0 la tratarían como no válida y la sobrescribirían.

## Decisión

`videosPerRow` sigue en `youtubeSettings` y se excluye de la réplica, porque es la opción más simple que cumple:

1. **Ajustes propios del equipo**: `modules/settings.js` los enumera en una constante, `DEVICE_SETTINGS`, hoy solo con
   `videosPerRow`. `parseSyncData` los quita de lo que se envía y de lo que se recibe.
2. **Al recibir** se aplican los demás ajustes y se conserva el valor local, leído dentro del cerrojo de ajustes.
3. **Copia de seguridad**: lo conserva. Es un traslado que pide la persona, no automático.
4. **Actualización**: si `lastHash` es el hash que habría calculado la 1.1.0 con los datos locales y cualquiera de los
   valores de `videosPerRow`, lo local está sincronizado: `lastHash` pasa al hash nuevo y `dirtySince` a `null`, antes
   de decidir ningún envío o recepción. Se prueban todos los valores porque la 1.1.0 pudo dejar pendiente de envío un
   cambio que era solo de ese ajuste.
5. **Réplicas de la 1.1.0**: para saber si una réplica trae algo nuevo se compara el hash de su contenido ya validado y
   sin los ajustes propios del equipo, además de `meta.hash`. La integridad se sigue comprobando con `meta.hash`.
6. El formato y la `version` de la réplica no cambian.

## Consecuencias

- Se gana: cada equipo conserva sus vídeos por fila; cambiarlos no provoca envíos ni avisos en los demás.
- Se pierde: en un equipo nuevo hay que elegirlos una vez. Un valor ya sobrescrito por otro equipo no se recupera.
- Transitorio: un equipo que siga en 1.1.0 y reciba una réplica sin el campo vuelve a Automático (`0`), y puede repetirlo
  cada vez que arranque su script de fondo, porque esa versión compara solo `meta.hash`. Sus grupos no se ven afectados.
  Se resuelve al actualizarlo.
- A vigilar: añadir otro ajuste a `DEVICE_SETTINGS` vuelve a cambiar el hash y necesita su propio tratamiento al
  actualizar; el del punto 4 solo cubre `videosPerRow`.
