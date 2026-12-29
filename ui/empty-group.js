// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Javier López Diego

/**
 * Aviso de grupo sin canales en suscripciones. Con todos los vídeos ocultos, el
 * indicador de carga de YouTube queda a la vista y YouTube pide más sin parar;
 * aquí se oculta (atributo en `<html>` y `ui/empty-group.css`) y se explica por
 * qué no hay vídeos. Se crea con `create(ctx)`; no toca el DOM hasta `sync`.
 */
const YouTubeGroupsEmptyGroup = (() => {
  const ATTRIBUTE = "data-youtube-groups-empty-group";
  const GRID_SELECTOR =
    'ytd-browse[page-subtype="subscriptions"]:not([hidden]) ytd-rich-grid-renderer';

  /**
   * Crea el componente.
   * @param {Object} ctx - Contexto compartido; usa `ctx.state`.
   * @returns {Readonly<Object>} API: `sync`, que también se llama en
   *   cada lote de mutaciones, por si YouTube pinta tarde o rehace la
   *   cuadrícula; solo escribe si algo cambia.
   */
  function create(ctx) {
    /** Aviso, creado la primera vez que hace falta y reutilizado. */
    let notice = null;

    /** @returns {HTMLElement} Aviso con el botón que abre el editor. */
    function createNotice() {
      const element = document.createElement("div");
      element.className = "youtube-groups__empty-group";

      const text = document.createElement("p");
      text.setAttribute("role", "status");
      text.className = "youtube-groups__empty-group-text";
      text.textContent = "Este grupo no tiene canales";

      const edit = document.createElement("button");
      edit.type = "button";
      edit.className = "youtube-groups__text-button";
      edit.textContent = "Editar grupos";
      edit.addEventListener("click", () => {
        browser.runtime
          .sendMessage({ type: "youtube-groups:open-editor" })
          .catch((error) => {
            console.error(
              "[ChannelTree] No se pudo abrir el editor de grupos",
              error,
            );
          });
      });
      element.append(text, edit);
      return element;
    }

    /**
     * Pone o quita el aviso según la selección, los ajustes y la página. Sin
     * cuadrícula no hay dónde explicarlo y tampoco se para la carga.
     */
    function sync() {
      const { state } = ctx;
      const isEmpty =
        YouTubeGroupsPages.getPageType(window.location.pathname) ===
          "subscriptions" &&
        YouTubeGroupsVisibility.isEmptyGroupFilter(
          {
            hasFilter: state.activeSelection.length > 0,
            channelUrls: state.activeSelectionUrls,
            exclude: state.activeSelectionExclude === true,
          },
          state.settings,
        );
      const grid = isEmpty ? document.querySelector(GRID_SELECTOR) : null;
      const root = document.documentElement;
      if (root.hasAttribute(ATTRIBUTE) !== Boolean(grid)) {
        root.toggleAttribute(ATTRIBUTE, Boolean(grid));
      }
      if (!grid) {
        notice?.remove();
        return;
      }
      notice ??= createNotice();
      // Detrás: justo delante de la cuadrícula puede ir la barra de grid-layout
      if (grid.nextElementSibling !== notice) {
        grid.after(notice);
      }
    }

    return Object.freeze({ sync });
  }

  return Object.freeze({ create });
})();
