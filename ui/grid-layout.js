// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Javier López Diego

/**
 * Vídeos por fila en suscripciones (ADR 0051): pone o quita en `<html>` el
 * atributo `data-youtube-groups-videos-per-row`, del que cuelgan las reglas de
 * `ui/grid-layout.css`. Se crea con `create(ctx)`; no toca el DOM hasta
 * `start()`.
 */
const YouTubeGroupsGridLayout = (() => {
  const ATTRIBUTE = "data-youtube-groups-videos-per-row";

  /**
   * Crea el componente.
   * @param {Object} ctx - Contexto compartido (`ctx.state.settings` y
   *   `ctx.state.settingsLoaded`).
   * @returns {{start: function(): void, sync: function(string=): void,
   *   noteMutations: function(): void}} API del componente.
   */
  function create(ctx) {
    /** Ruta de la última sincronización. */
    let syncedPath = null;

    /**
     * Recalcula el atributo de `<html>`; solo escribe si cambia.
     * @param {string} [pathname] - Ruta a evaluar (por defecto, la actual;
     *   en yt-navigate-start, la de destino). La que se recuerda para el
     *   observer es siempre la actual.
     */
    function sync(pathname = window.location.pathname) {
      syncedPath = window.location.pathname;
      if (!ctx.state.settingsLoaded) {
        return;
      }
      const perRow = YouTubeGroupsPages.getVideosPerRow(
        YouTubeGroupsPages.getPageType(pathname),
        ctx.state.settings.videosPerRow,
      );
      const root = document.documentElement;
      if (perRow === null) {
        if (root.hasAttribute(ATTRIBUTE)) {
          root.removeAttribute(ATTRIBUTE);
        }
      } else if (root.getAttribute(ATTRIBUTE) !== String(perRow)) {
        root.setAttribute(ATTRIBUTE, String(perRow));
      }
    }

    /** Registra los escuchadores de navegación y hace la primera sincronización. */
    function start() {
      document.addEventListener("yt-navigate-start", (event) => {
        let destination = null;
        try {
          destination = YouTubeGroupsPages.getNavigationPathname(
            event.detail?.url,
            window.location.origin,
          );
        } catch {
          // detail puede ser inaccesible desde el content script.
        }
        sync(destination ?? window.location.pathname);
      });
      document.addEventListener("yt-navigate-finish", () => sync());
      window.addEventListener("popstate", () => sync());
      sync();
    }

    /** Parte del observer de mutaciones: resincroniza si cambió la ruta. */
    function noteMutations() {
      if (window.location.pathname !== syncedPath) {
        sync();
      }
    }

    return { start, sync, noteMutations };
  }

  return { create };
})();
