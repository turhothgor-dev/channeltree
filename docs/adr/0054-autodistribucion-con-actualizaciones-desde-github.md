# 0054 · Autodistribución (unlisted) con actualizaciones desde GitHub

- Estado: rechazada
- Fecha: 2026-12-02

> **Resolución (2026-12-02):** se rechaza. La `1.0.0` ya está publicada en AMO y se sigue en el canal listed (ADR
> 0048). Se quitan el `update_url` de la raíz del manifiesto y la carpeta `releases/`, y un test impide que vuelvan
> (plan `docs/plans/2026-12-02-quitar-update-url.md`). Se conserva el ADR por el diagnóstico del intento anterior y
> por si algún día se quiere autodistribuir.

## Contexto

El ADR 0048 decidió publicar en AMO en el canal listed y descartó la autodistribución. Después, el repositorio ha ido
en la otra dirección: se añadió `releases/channeltree-1.0.0.xpi` y un `update_url` que apunta a la carpeta `releases/`
de GitHub. Ese intento no funciona:

- `update_url` está en la **raíz** del manifiesto, que es la clave de Chrome. Firefox la ignora (`web-ext lint`:
  `MANIFEST_UNUSED_UPDATE`). La de Firefox es `browser_specific_settings.gecko.update_url`.
- La URL es una página HTML de GitHub (`/tree/main/releases`), no un manifiesto de actualizaciones JSON.
- El `.xpi` de `releases/` no está firmado (no tiene `META-INF/`): Firefox estable no lo instala.
- `releases/` no está en `ignoreFiles` de `web-ext-config.mjs`: el siguiente paquete llevaría dentro el `.xpi` anterior.
- Con `gecko.update_url`, `web-ext lint` sin modo autoalojado da el error `MANIFEST_UPDATE_URL` (AMO lo prohíbe en
  listed).

## Decisión

La extensión se distribuye fuera del catálogo de AMO (canal **unlisted**: AMO solo firma) y se actualiza desde GitHub:

- **Paquete**: el `.xpi` firmado se sube como asset de una GitHub Release con el tag `vX.Y.Z` y el nombre
  `channeltree-X.Y.Z.xpi`. URL: `https://github.com/turhothgor-dev/channeltree/releases/download/vX.Y.Z/channeltree-X.Y.Z.xpi`.
  Los binarios no se versionan en git.
- **Manifiesto de actualizaciones**: `updates.json` en la raíz del repositorio, con el formato de Firefox
  (`addons` → id de Gecko → `updates` → `{ version, update_link }`), servido por
  `https://raw.githubusercontent.com/turhothgor-dev/channeltree/main/updates.json`. Solo lista la versión actual: Firefox
  instala la mayor versión compatible y no necesita el historial.
- **`manifest.json`**: se quita el `update_url` de la raíz y se pone ese URL en
  `browser_specific_settings.gecko.update_url`. El id `channeltree@turhothgor` es el definitivo (ADR 0050).
- **Lint y paquete**: `web-ext-config.mjs` activa `lint.selfHosted` y excluye `updates.json` y `releases` del paquete.
- **Mantenimiento**: `updates.json` se edita a mano en el commit `chore: release vX.Y.Z` (una línea de versión y un
  URL). Un test exige que liste la versión de `manifest.json` con el URL esperado, así que `make release-check` falla
  si se olvida. Sin generador: el cambio es trivial y los agentes no escriben ficheros con scripts.
- **Firma**: `make publish` firma con `web-ext sign --channel=unlisted` y espera la firma para descargar el `.xpi`
  firmado. Lo ejecuta una persona, igual que en el ADR 0048; también la GitHub Release y el `git push`.

## Alternativas descartadas

- **Seguir en AMO listed (ADR 0048)**: más simple (basta con quitar `update_url`) y da catálogo y actualizaciones
  sin infraestructura. Se descarta solo si la persona confirma que quiere autodistribuir; es la opción B del plan.
- **Listed y autodistribución a la vez con el mismo manifiesto**: AMO rechaza `gecko.update_url` en listed, así que
  exigiría dos manifiestos o dos ids. Demasiado para el beneficio.
- **GitHub Pages**: sirve JSON con su tipo, pero exige activar y mantener Pages. Firefox lee el manifiesto como texto,
  así que el `text/plain` de `raw.githubusercontent.com` basta.
- **`updates.json` como asset de la última release** (`releases/latest/download/updates.json`): no queda versionado ni
  se puede probar en el repositorio.
- **`.xpi` versionados en `releases/`**: engordan la historia de git con binarios y repiten lo que ya ofrecen las
  GitHub Releases.
- **`update_hash`**: opcional con HTTPS, y Firefox comprueba la firma de Mozilla igualmente. Se puede añadir después.

## Consecuencias

- La primera versión autodistribuida tiene que llevar ya el `gecko.update_url` correcto: un paquete firmado sin él
  nunca se actualiza solo. Por eso no sirve firmar el `1.0.0` actual; la primera será la `1.0.1` o posterior.
- Orden de publicación: se sube el tag, se firma, se crea la Release con el asset y **después** se sube `main` (que es
  de donde lee `updates.json`). Si se hace al revés, Firefox ve una versión cuyo asset da 404 y vuelve a intentarlo en
  la siguiente comprobación.
- Los usuarios instalan desde el asset de la Release. GitHub lo sirve como `application/octet-stream`, así que Firefox
  lo descarga en vez de ofrecer instalarlo: se instala desde `about:addons` → «Instalar complemento desde archivo».
- La extensión deja de estar en el catálogo de AMO y no pasa su revisión pública (la firma unlisted es automática).
- No afecta a Chrome (ADR 0049): el generador de su manifiesto quita `browser_specific_settings`.
