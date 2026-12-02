// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Javier López Diego

/**
 * Vídeos por fila en suscripciones (ADR 0051 y 0052): pone o quita en `<html>`
 * el atributo `data-youtube-groups-videos-per-row`, del que cuelgan las reglas
 * de `ui/grid-layout.css`, y mantiene en el feed la barra
 * `#youtube-groups-grid-bar` (justo después de `#title-text` en el `h2` de la
 * primera sección con cabecera; si no la hay, hermana anterior de
 * `ytd-rich-grid-renderer`) con la que se elige el valor. Se crea con `create(ctx)`; no toca el DOM
 * hasta `start()`.
 */
const YouTubeGroupsGridLayout = (() => {
  const ATTRIBUTE = "data-youtube-groups-videos-per-row";
  const BAR_ID = "youtube-groups-grid-bar";
  const BROWSE_SELECTOR =
    'ytd-browse[page-subtype="subscriptions"]:not([hidden])';
  const GRID_SELECTOR = `${BROWSE_SELECTOR} ytd-rich-grid-renderer`;
  const TITLE_HEADING_SELECTOR =
    `${GRID_SELECTOR} ytd-rich-section-renderer ytd-shelf-renderer ` +
    "#title-container h2";

  /**
   * Crea el componente.
   * @param {Object} ctx - Contexto compartido (`ctx.state.settings`,
   *   `ctx.state.settingsLoaded` y, solo al pulsar la barra, `ctx.toast`, que
   *   se crea después).
   * @returns {{start: function(): void, sync: function(string=): void,
   *   noteMutations: function(): void}} API del componente.
   */
  function create(ctx) {
    /** Ruta de la última sincronización. */
    let syncedPath = null;
    /** Barra, creada la primera vez que hace falta y reutilizada. */
    let bar = null;
    let barCheckScheduled = false;
    let saving = false;

    /**
     * Escribe un atributo solo si cambia.
     * @param {Element} element - Elemento.
     * @param {string} name - Nombre del atributo.
     * @param {string} value - Valor.
     */
    function setAttr(element, name, value) {
      if (element.getAttribute(name) !== value) {
        element.setAttribute(name, value);
      }
    }

    /**
     * Marca como pulsado solo el botón de un valor.
     * @param {number} value - Valor de `videosPerRow`.
     */
    function reflect(value) {
      if (!bar) {
        return;
      }
      for (const button of bar.querySelectorAll("button")) {
        setAttr(
          button,
          "aria-pressed",
          String(Number(button.dataset.videosPerRow) === value),
        );
      }
    }

    /**
     * Habilita o deshabilita los botones de la barra.
     * @param {boolean} disabled - Si quedan deshabilitados.
     */
    function setDisabled(disabled) {
      for (const button of bar?.querySelectorAll("button") ?? []) {
        button.disabled = disabled;
      }
    }

    /**
     * Guarda el valor elegido en la barra.
     * @param {MouseEvent} event - Clic dentro del grupo de botones.
     */
    async function onBarClick(event) {
      const button = event.target.closest?.("button[data-videos-per-row]");
      if (!button || saving) {
        return;
      }
      const value = Number(button.dataset.videosPerRow);
      if (value === ctx.state.settings.videosPerRow) {
        return;
      }
      saving = true;
      reflect(value);
      setDisabled(true);
      try {
        const result = await YouTubeGroupsSettings.updateSettings({
          videosPerRow: value,
        });
        reflect(result.settings.videosPerRow);
      } catch (error) {
        console.error("[ChannelTree] No se pudo guardar el ajuste", error);
        reflect(ctx.state.settings.videosPerRow);
        ctx.toast.show("No se pudo guardar el ajuste: " + error.message);
      } finally {
        saving = false;
        setDisabled(false);
      }
    }

    /**
     * Crea la barra la primera vez (sin innerHTML).
     * @returns {HTMLElement} Barra.
     */
    function ensureBar() {
      if (bar) {
        return bar;
      }
      bar = document.createElement("div");
      bar.id = BAR_ID;
      bar.className = "youtube-groups__grid-bar";

      const label = document.createElement("span");
      label.className = "youtube-groups__grid-bar-label";
      label.textContent = "Vídeos por fila";

      const options = document.createElement("div");
      options.className = "youtube-groups__grid-bar-options";
      options.setAttribute("role", "group");
      options.setAttribute("aria-label", "Vídeos por fila en Suscripciones");
      for (const value of YouTubeGroupsSettings.VIDEOS_PER_ROW) {
        const button = document.createElement("button");
        button.type = "button";
        button.className =
          "youtube-groups__grid-bar-option youtube-groups__text-button " +
          "youtube-groups__text-button--small";
        button.dataset.videosPerRow = String(value);
        button.textContent = value === 0 ? "Automático" : String(value);
        button.setAttribute("aria-pressed", "false");
        options.append(button);
      }
      options.addEventListener("click", onBarClick);

      bar.append(label, options);
      return bar;
    }

    /**
     * Busca el título de la primera sección con cabecera de la cuadrícula
     * visible, por estructura y sin depender del texto.
     * @returns {Element|null} `#title-text` hijo directo del `h2`, o null.
     */
    function findTitleAnchor() {
      const headings = document.querySelectorAll(TITLE_HEADING_SELECTOR);
      for (const heading of headings) {
        for (const child of heading.children) {
          if (child.id === "title-text") {
            return child;
          }
        }
      }
      return null;
    }

    /** @returns {boolean} Si la barra está en su sitio (título o respaldo). */
    function isBarInPlace() {
      if (bar === null || !bar.isConnected) {
        return false;
      }
      const anchor = findTitleAnchor();
      if (anchor) {
        return (
          bar.previousElementSibling === anchor &&
          bar.parentElement === anchor.parentElement
        );
      }
      return (
        bar.nextElementSibling?.localName === "ytd-rich-grid-renderer" &&
        bar.closest(BROWSE_SELECTOR) !== null
      );
    }

    /** Quita la barra del DOM si está puesta. */
    function removeBar() {
      if (bar?.isConnected) {
        bar.remove();
      }
    }

    /**
     * Coloca la barra tras el título de la sección; sin cabecera, antes de la
     * cuadrícula; sin cuadrícula, la quita.
     */
    function placeBar() {
      const element = ensureBar();
      if (isBarInPlace()) {
        return;
      }
      const anchor = findTitleAnchor();
      if (anchor) {
        anchor.after(element);
        return;
      }
      const grid = document.querySelector(GRID_SELECTOR);
      if (grid) {
        grid.before(element);
      } else {
        removeBar();
      }
    }

    /** @returns {boolean} Si hay que tener la barra en la página actual. */
    function wantsBar() {
      return (
        ctx.state.settingsLoaded &&
        YouTubeGroupsPages.getPageType(window.location.pathname) ===
          "subscriptions"
      );
    }

    /** Recoloca la barra en el siguiente frame, como mucho una vez por frame. */
    function scheduleBarCheck() {
      if (barCheckScheduled) {
        return;
      }
      barCheckScheduled = true;
      requestAnimationFrame(() => {
        barCheckScheduled = false;
        if (wantsBar() && !isBarInPlace()) {
          placeBar();
        }
      });
    }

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

      if (YouTubeGroupsPages.getPageType(pathname) === "subscriptions") {
        ensureBar();
        reflect(ctx.state.settings.videosPerRow);
        placeBar();
      } else {
        removeBar();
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
      if (wantsBar() && !isBarInPlace()) {
        scheduleBarCheck();
      }
    }

    return { start, sync, noteMutations };
  }

  return { create };
})();
