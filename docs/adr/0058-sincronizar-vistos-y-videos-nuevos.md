# 0058 · Sincronizar los vídeos vistos y el contador de nuevos, fusionando

- Estado: aceptada
- Fecha: 2026-12-29
- Modifica: [0028](0028-sincronizacion-con-storage-sync.md) (punto 1 y alternativa descartada «Sincronizar también vistos
  y listas»: los vistos y los vídeos nuevos se sincronizan, con un límite; las listas siguen fuera)

## Contexto

Con la sincronización activa, un vídeo visto en un equipo sigue sin ver en el otro, y cada equipo muestra un número
distinto en la marca de cada grupo. Ese número sale de cuatro datos locales: los vídeos observados en el feed, la última
visita a cada grupo, la fecha desde la que se cuenta (`since`) y los vistos.

Restricciones:

- `storage.sync` da 100 KB para todo, y los vistos crecen sin límite (ADR 0002).
- Los dos equipos cambian estos datos a menudo y casi a la vez. «Gana el último», la regla de los grupos, perdería vistos.
- Conviven versiones: la 1.2.0 solo conoce las claves `ygSync:*` y escribe hasta 95 KiB de ellas.
- El script de fondo se detiene y arranca: no puede fiarse de haber visto todos los cambios.

## Opciones consideradas

- **Meterlos en la réplica de los grupos**: un solo formato, pero hereda «gana el último», reenvía todo el árbol con cada
  vídeo visto y desactiva la sincronización de los grupos si no caben.
- **Una réplica por equipo**: sin conflictos al escribir, pero repite los datos en cada equipo y gasta la cuota.
- **Una réplica común que se fusiona, en partes independientes**: ocupa una vez y no pierde cambios; pide una regla de
  fusión para cada dato.
- **Sincronizar solo las visitas y los vistos, sin los vídeos**: ocupa menos, pero el número seguiría sin coincidir hasta
  que cada equipo leyera el mismo feed.

## Decisión

Una réplica común, aparte de la de los grupos, que cada equipo lee, fusiona con lo suyo y completa:

1. **Claves**: `ygActivity:w0`…`w3` (vistos), `ygActivity:v0`…`v3` (vídeos nuevos) y `ygActivity:a` (visitas y `since`).
   Cada vídeo va siempre a la misma parte, según su id. Cada parte se lee y se fusiona sola: un conflicto entre partes no
   deja datos a medias. La 1.2.0 las ignora.
2. **Vistos**: por cada vídeo, si está visto y cuándo cambió. Gana el cambio más reciente; a igualdad, visto. Desmarcar
   también viaja. Para saber qué ha cambiado aquí sin depender de eventos, cada equipo guarda lo último sincronizado en
   `youtubeActivitySync` y lo compara con sus vistos.
3. **Visitas y `since`**: la visita más reciente de cada grupo y el `since` más antiguo.
4. **Vídeos nuevos**: solo viajan los que aún cuentan como nuevos para algún grupo. Si dos equipos tienen el mismo, vale
   el que se observó antes.
5. **Límite**: lo que dejan libre los grupos dentro de los 95 KiB, a partes iguales y con 8 000 bytes como mucho por
   parte: unos 1 600 vistos, 500 vídeos nuevos y 150 grupos visitados. Se quedan los más recientes; en los vídeos nuevos,
   los que ya están no se quitan para meter otros. Lo que no cabe no se borra de ningún equipo.
6. **Los grupos tienen prioridad**: si al enviarlos no caben junto a estas partes, se quitan las partes y se rehacen
   después más pequeñas. Un fallo aquí no desactiva la sincronización de los grupos.
7. **Sin bucles**: un equipo solo escribe una parte si aporta algo que no está en ella, o si pasa del límite.
8. **Misma casilla**: se activa con la sincronización que ya existe, sin otra opción y sin avisos al recibir. Al activarla
   se suman los vistos de los dos equipos, también con «Traer los sincronizados».

## Consecuencias

- Se gana: los vistos y el número de cada grupo coinciden entre equipos, sin permisos, red propia ni dependencias.
- Se pierde: con muchos canales queda menos sitio para los vistos. Desmarcar un vídeo antiguo que ya no cabe no llega al
  otro equipo, y si después hay más sitio puede volver a salir visto. Por encima de los límites, los números pueden diferir.
- Restaurar una copia de seguridad cambia los vistos en todos los equipos: los que no están en ella se desmarcan.
- Los ids de los vídeos vistos pasan por la cuenta de Firefox de la persona; se dice en Opciones, en el `README.md` y en la
  política de privacidad.
- A vigilar: Firefox sincroniza cada varios minutos, así que la coincidencia no es inmediata. Un equipo en la 1.2.0 no hace
  sitio a los grupos: si crecen de golpe casi hasta el límite, puede desactivarse con el aviso de falta de espacio hasta
  actualizarlo.
- A vigilar: el fondo y las pestañas no comparten cerrojo (ADR 0005). Si los dos escriben los vistos a la vez, se puede
  perder uno de los cambios. Por eso lo recibido no se da por sincronizado hasta encontrarlo en local en la siguiente
  fusión: si una pestaña lo pisa, se vuelve a recibir. A cambio, desmarcar un vídeo en los segundos siguientes a recibirlo
  puede no tener efecto.
