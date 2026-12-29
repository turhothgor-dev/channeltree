// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Javier López Diego

/**
 * Barra de grupos en la guía colapsada de YouTube (ADR 0056 y 0057): quitar
 * filtros, un botón por grupo de primer nivel, "Sin grupo" y el engranaje de
 * opciones. Se crea con `create(ctx)`; no toca el DOM hasta `render`.
 */
const YouTubeGroupsMiniGuide = (() => {
  const { getGroups } = YouTubeGroupsStorage;
  const {
    createGroupMark,
    createUiIconSvg,
    describeNewVideos,
    GROUP_ICON_SIZES,
  } = YouTubeGroupsIconsDom;

  const MINI_GUIDE_SELECTOR = "ytd-mini-guide-renderer";
  const SECTION_ID = "youtube-groups-mini-guide";
  const DEFAULT_COLOR = "#909090";

  /**
   * Crea el componente de la guía colapsada.
   * @param {Object} ctx - Contexto compartido de `content.js`; usa `ctx.state`,
   *   `ctx.setActiveSelection`, `ctx.guide.toggleSelectionItem` y
   *   `ctx.panel.toggleMenu`.
   * @returns {Readonly<Object>} API: `render`, `checkPlacement` y
   *   `updateNewVideoCounts`.
   */
  function create(ctx) {
    let checkScheduled = false;
    /** Lo pintado en los botones; si no cambia, se reutilizan. */
    let renderedSignature = null;
    let resizeObserver = null;
    let observedItems = null;

    const getSection = () => document.getElementById(SECTION_ID);

    /**
     * Lista de iconos de la guía colapsada de YouTube.
     * @returns {Element|null} `null` si YouTube no la ha creado.
     */
    const getYouTubeItems = () =>
      document.querySelector(`${MINI_GUIDE_SELECTOR} > #items`);

    /**
     * Alinea la barra con los iconos de YouTube y le da el alto que queda
     * debajo. Con la guía oculta no hay medidas y no hace nada.
     */
    function updateLayout() {
      const section = getSection();
      const items = getYouTubeItems();
      if (!section || !items) {
        return;
      }
      const itemsRect = items.getBoundingClientRect();
      if (itemsRect.height === 0) {
        return;
      }
      const offset =
        parseFloat(section.style.getPropertyValue("--yg-mini-guide-offset")) ||
        0;
      const left = section.getBoundingClientRect().left - offset;
      section.style.setProperty(
        "--yg-mini-guide-offset",
        `${Math.round(itemsRect.left - left)}px`,
      );
      section.style.setProperty(
        "--yg-mini-guide-top",
        `${Math.round(itemsRect.bottom)}px`,
      );
    }

    /**
     * Recalcula las medidas cuando los iconos de YouTube se muestran o cambian
     * de tamaño. El alto de la ventana ya lo sigue el CSS.
     * @param {Element} items - Lista de iconos de YouTube.
     */
    function observeItems(items) {
      if (items !== observedItems && typeof ResizeObserver === "function") {
        resizeObserver?.disconnect();
        resizeObserver = new ResizeObserver(updateLayout);
        resizeObserver.observe(items);
        observedItems = items;
      }
    }

    /**
     * Crea la barra: quitar filtros, la lista vacía y el engranaje.
     * @returns {HTMLElement} Barra.
     */
    function createSection() {
      const section = document.createElement("div");
      section.id = SECTION_ID;
      section.className = "youtube-groups__mini-guide";
      section.setAttribute("role", "group");
      section.setAttribute("aria-label", "Grupos de ChannelTree");

      const clear = document.createElement("button");
      clear.type = "button";
      clear.className =
        "youtube-groups__mini-guide-clear youtube-groups__icon-button";
      clear.title = "Limpiar selección";
      clear.setAttribute("aria-label", "Limpiar selección");
      clear.append(createUiIconSvg("recycle", 20));
      clear.addEventListener("click", () => ctx.setActiveSelection([]));

      const list = document.createElement("div");
      list.className = "youtube-groups__mini-guide-list";
      section.append(
        clear,
        list,
        YouTubeGroupsGuideSection.createMenuButton(
          ctx,
          "youtube-groups__mini-guide-menu-button",
        ),
      );
      return section;
    }

    /**
     * Crea el botón "Sin grupo".
     * @returns {HTMLButtonElement} Botón.
     */
    function createUngroupedButton() {
      const button = document.createElement("button");
      button.type = "button";
      button.className =
        "youtube-groups__mini-guide-group youtube-groups__mini-guide-ungrouped";
      button.setAttribute("aria-label", "Sin grupo");
      button.append(createUiIconSvg("ungrouped", GROUP_ICON_SIZES.guide));
      button.addEventListener("click", () =>
        ctx.guide.toggleSelectionItem(YouTubeGroupsFilter.UNGROUPED_FILTER),
      );
      return button;
    }

    /**
     * Crea el botón de un grupo.
     * @param {Array<Object>} groups - Árbol de grupos.
     * @param {Object} item - Elemento de `getMiniGuideItems`.
     * @returns {HTMLButtonElement} Botón.
     */
    function createGroupButton(groups, item) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "youtube-groups__mini-guide-group";
      button.title = item.name;
      button.setAttribute("aria-label", item.name);
      button.setAttribute("data-mini-group-id", item.id);

      const color = YouTubeGroups.getGroupAppearance(groups, item.id)?.color;
      const mark = document.createElement("span");
      mark.className = "youtube-groups__mini-guide-mark";
      mark.setAttribute("aria-hidden", "true");
      if (color) {
        mark.style.setProperty("--yg-group-color", color);
      }
      const icon = createGroupMark(groups, item.id, GROUP_ICON_SIZES.guide);
      if (icon) {
        // Sin su título, para que se vea el nombre del grupo
        icon.removeAttribute("title");
        mark.append(icon);
      } else {
        mark.classList.add("youtube-groups__mini-guide-mark--initials");
        mark.textContent = item.initials;
        mark.style.setProperty(
          "--yg-bullet-text",
          YouTubeGroupsIcons.getContrastTextColor(color || DEFAULT_COLOR),
        );
      }
      button.append(mark);
      button.addEventListener("click", () =>
        ctx.guide.toggleSelectionItem({ type: "group", id: item.id }),
      );
      return button;
    }

    /**
     * Pinta la barra tras los iconos de YouTube. Sin guía colapsada no hace
     * nada. "Sin grupo" solo sale si hay suscripciones sin grupo o si es la
     * selección activa.
     * @param {Array<Object>} groups - Árbol de grupos.
     */
    function render(groups) {
      const youtubeItems = getYouTubeItems();
      if (!youtubeItems) {
        return;
      }
      const selection = ctx.state.activeSelection;
      const items = YouTubeGroupsGuide.getMiniGuideItems(groups, selection);
      const ungroupedCount =
        YouTubeGroupsSubscriptions.getUnclassifiedSubscriptions(
          ctx.state.subscriptions,
          groups,
        ).length;
      const ungroupedSelected = selection.includes("ungrouped");
      const showUngrouped = ungroupedCount > 0 || ungroupedSelected;
      let section = getSection();
      if (!section) {
        section = createSection();
        renderedSignature = null;
      }
      if (youtubeItems.nextElementSibling !== section) {
        youtubeItems.after(section);
      }

      const signature = JSON.stringify([
        showUngrouped,
        ...items.map((item) => [
          item.id,
          item.name,
          YouTubeGroups.getGroupAppearance(groups, item.id),
        ]),
      ]);
      const list = section.querySelector(".youtube-groups__mini-guide-list");
      if (signature !== renderedSignature) {
        renderedSignature = signature;
        list.replaceChildren(
          ...items.map((item) => createGroupButton(groups, item)),
          ...(showUngrouped ? [createUngroupedButton()] : []),
        );
      }
      items.forEach((item, index) => {
        const button = list.children[index];
        button.setAttribute("aria-pressed", String(item.selected));
        button.classList.toggle(
          "youtube-groups__mini-guide-group--active",
          item.selected || item.containsSelection,
        );
      });
      if (showUngrouped) {
        const button = list.lastElementChild;
        button.title = `Sin grupo (${ungroupedCount})`;
        button.setAttribute("aria-pressed", String(ungroupedSelected));
        button.classList.toggle(
          "youtube-groups__mini-guide-group--active",
          ungroupedSelected,
        );
      }
      section.querySelector(".youtube-groups__mini-guide-clear").disabled =
        selection.length === 0;

      updateNewVideoCounts();
      updateLayout();
      observeItems(youtubeItems);
    }

    /**
     * Actualiza el número de vídeos nuevos de cada grupo con
     * `ctx.state.newVideoCounts`, sin rehacer los botones.
     */
    function updateNewVideoCounts() {
      for (const button of getSection()?.querySelectorAll(
        "[data-mini-group-id]",
      ) ?? []) {
        const count =
          ctx.state.newVideoCounts?.get(
            button.getAttribute("data-mini-group-id"),
          ) ?? 0;
        let badge = button.querySelector(".youtube-groups__mini-guide-count");
        if (!(count > 0)) {
          badge?.remove();
          button.removeAttribute("aria-description");
          continue;
        }
        if (!badge) {
          badge = document.createElement("span");
          badge.className = "youtube-groups__mini-guide-count";
          badge.setAttribute("aria-hidden", "true");
          button.append(badge);
        }
        const text = count > 99 ? "99+" : String(count);
        if (badge.textContent !== text) {
          badge.textContent = text;
        }
        button.setAttribute("aria-description", describeNewVideos(count));
      }
    }

    /**
     * Final del observer de mutaciones: si YouTube ha creado o rehecho su guía
     * colapsada, programa como mucho un pintado por frame.
     */
    function checkPlacement() {
      const items = getYouTubeItems();
      if (
        checkScheduled ||
        !items ||
        items.nextElementSibling?.id === SECTION_ID
      ) {
        return;
      }
      checkScheduled = true;
      requestAnimationFrame(() => {
        checkScheduled = false;
        getGroups()
          .then(render)
          .catch((error) => {
            console.error(
              "[ChannelTree] No se pudo pintar la guía colapsada",
              error,
            );
          });
      });
    }

    return Object.freeze({ render, checkPlacement, updateNewVideoCounts });
  }

  return Object.freeze({ create });
})();
