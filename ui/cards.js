// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Javier López Diego

/**
 * Tarjetas de vídeo y resultados de canal: detección del canal, controles
 * sobre la miniatura, filtrado y visibilidad, y su programación. Se crea con
 * `create(ctx)`; no toca el DOM al crearse.
 */
const YouTubeGroupsCards = (() => {
  const { setCardButtonContent, shieldControlEvents } = YouTubeGroupsIconsDom;
  const { normalizeChannelUrl } = YouTubeGroups;

  /**
   * Crea el componente de tarjetas.
   * @param {Object} ctx - Contexto compartido de `content.js`.
   * @returns {Readonly<Object>} API: `VIDEO_CARD_SELECTOR`, `WATCHED_CLASS`,
   *   `VIDEO_ID_ATTRIBUTE`, `applyVisibilityToAllCards`,
   *   `applyNewVideoBadgesToAllCards`, `findVideoId`, `getChannelFromCard`, `getCurrentVideoChannel`,
   *   `refreshChannelNameIndex`, `refreshChannelColorIndex`,
   *   `applyCardVisibility`, `showAllVideoCards`,
   *   `filterAllDetectedCards`, `scheduleCardsIn`, `scheduleContainingCard`,
   *   `scanDocument`, `nodeBelongsToCurrentVideoOwner` y `resetDetectedCards`.
   */
  function create(ctx) {
    const VIDEO_CARD_SELECTOR = [
      "ytd-rich-item-renderer",
      "ytd-video-renderer",
      "ytd-grid-video-renderer",
      "ytd-compact-video-renderer",
      "ytd-playlist-video-renderer",
      // Recomendaciones de /watch; en inicio la tarjeta es el rich-item
      // Los de listas y mixes (enlace con list=) no son vídeos
      'yt-lockup-view-model:not(ytd-rich-item-renderer yt-lockup-view-model):not(:has(a[href*="list="]))',
      // Estanterías de Shorts (búsqueda, suscripciones, canal); sin botones
      "ytd-reel-item-renderer:not(ytd-rich-item-renderer *)",
      "ytm-shorts-lockup-view-model:not(ytd-rich-item-renderer *)",
      "ytm-shorts-lockup-view-model-v2:not(ytd-rich-item-renderer *)",
    ].join(",");

    /**
     * Índice nombre de canal → URL de los canales guardados; sirve para
     * identificar tarjetas sin enlace de canal.
     * @type {Map<string, string>}
     */
    let channelNameIndex = new Map();

    /**
     * Índice clave de canal → colores de sus grupos (línea de color).
     * @type {Map<string, string[]>}
     */
    let channelColorIndex = new Map();

    const WATCHED_CLASS = "youtube-groups--watched";
    const VIDEO_ID_ATTRIBUTE = "data-youtube-groups-video-id";

    /**
     * Reaplica la visibilidad a todas las tarjetas de vídeo.
     */
    function applyVisibilityToAllCards() {
      for (const card of document.querySelectorAll(VIDEO_CARD_SELECTOR)) {
        applyCardVisibility(card);
      }
      // `?.`: los tests de tarjetas no crean el aviso de grupo sin canales
      ctx.emptyGroup?.sync();
    }

    /**
     * Busca el ID del vídeo de una tarjeta en su primer enlace válido.
     * @param {Element} card - Tarjeta de vídeo.
     * @returns {string|null} ID de 11 caracteres o null.
     */
    function findVideoId(card) {
      for (const link of card.querySelectorAll("a[href]")) {
        const videoId = YouTubeGroupsWatched.extractVideoId(
          link.getAttribute("href"),
        );
        if (videoId) {
          return videoId;
        }
      }
      return null;
    }

    let detectedCards = new WeakMap();
    const pendingCards = new Set();
    let processingScheduled = false;

    function getChannelName(link) {
      return (
        link.textContent.trim() ||
        link.getAttribute("aria-label")?.trim() ||
        link.getAttribute("title")?.trim() ||
        ""
      );
    }

    // Enlace con nombre y URL de canal de una tarjeta
    function findChannelLink(card) {
      for (const link of card.querySelectorAll("a[href]")) {
        if (getChannelName(link) && normalizeChannelUrl(link.href)) {
          return link;
        }
      }

      return null;
    }

    function getChannelFromCard(card) {
      const link = findChannelLink(card);

      return link
        ? { name: getChannelName(link), url: normalizeChannelUrl(link.href) }
        : null;
    }

    // Canal que `detectCard` guardó en la tarjeta (por enlace o por nombre)
    function getDetectedChannel(card) {
      const name = card.dataset.youtubeGroupsChannelName;
      const url = card.dataset.youtubeGroupsChannelUrl;

      return name && url ? { name, url } : null;
    }

    // "Añadir a grupo" queda deshabilitado mientras no se identifique el canal
    function updateAddButtonAvailability(card, button) {
      const known = Boolean(
        getChannelFromCard(card) || getDetectedChannel(card),
      );
      if (button.disabled !== !known) {
        button.disabled = !known;
      }
      if (known) {
        button.removeAttribute("title");
      } else if (button.title !== "No se pudo identificar el canal") {
        button.title = "No se pudo identificar el canal";
      }
    }

    /**
     * Crea el control de una tarjeta.
     * @param {Element} card Tarjeta sobre la que va el control.
     * @param {{videoButtons?: boolean, channel?: {name: string, url: string}}} [options]
     *   `videoButtons: false` deja solo "Añadir a grupo"; `channel` fija el canal
     *   en lugar de leerlo de la tarjeta al pulsar.
     * @returns {HTMLElement} Control con los botones.
     */
    function createSubscriptionChannelControl(card, options = {}) {
      const { videoButtons = true, channel = null, compact = false } = options;
      const control = document.createElement("span");
      control.className = "youtube-groups__subscription-control";
      if (compact) {
        control.classList.add("youtube-groups__subscription-control--compact");
      }

      const button = document.createElement("button");
      button.className =
        "youtube-groups__subscription-add-button action-button primary-button";
      button.type = "button";
      if (videoButtons) {
        setCardButtonContent(button, "+G", "Añadir a grupo", false);
      } else {
        button.textContent = "Añadir a grupo";
      }
      control.appendChild(button);

      shieldControlEvents(control);
      // Los manejadores delegados de YouTube no deben tomar la columna por la
      // miniatura y arrancar su vista previa (ADR 0053)
      for (const type of [
        "mouseover",
        "mouseout",
        "mousemove",
        "pointerover",
        "pointerout",
        "pointermove",
      ]) {
        control.addEventListener(type, (event) => event.stopPropagation());
      }

      button.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        // El canal se lee de la tarjeta al abrir, no al crear el control
        ctx.dropdowns.openSubscriptionGroupsForm(
          channel || getChannelFromCard(card) || getDetectedChannel(card),
          button,
        );
      });
      if (compact) {
        updateAddButtonAvailability(card, button);
      }

      if (!videoButtons) {
        return control;
      }

      const watchedButton = document.createElement("button");
      watchedButton.className =
        "youtube-groups__watched-button action-button secondary-button";
      watchedButton.type = "button";
      const initialVideoId = findVideoId(card);
      setCardButtonContent(watchedButton, null, "Marcar visto");
      ctx.watched.updateWatchedButton(
        watchedButton,
        initialVideoId,
        Boolean(initialVideoId) &&
          ctx.state.watchedVideos !== null &&
          YouTubeGroupsWatched.isVideoWatched(
            ctx.state.watchedVideos,
            initialVideoId,
          ),
      );
      control.appendChild(watchedButton);

      watchedButton.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        // El ID se lee de la tarjeta al pulsar: YouTube puede reutilizarla
        ctx.watched.toggleVideoWatched(findVideoId(card), watchedButton, card);
      });

      const playlistButton = document.createElement("button");
      playlistButton.className =
        "youtube-groups__playlist-button action-button secondary-button";
      playlistButton.type = "button";
      setCardButtonContent(playlistButton, "playlist-add", "Lista");
      playlistButton.disabled = !initialVideoId;
      control.appendChild(playlistButton);

      playlistButton.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        // Los datos se leen de la tarjeta al abrir: YouTube puede reutilizarla
        ctx.dropdowns.openPlaylistForm(
          getVideoDataFromCard(card),
          playlistButton,
        );
      });

      return control;
    }

    /**
     * Lee del DOM los datos de una tarjeta para guardarla en una lista.
     * @param {Element} card - Tarjeta de vídeo.
     * @returns {{id: string|null, title: string, channelName: string}} Datos del vídeo.
     */
    function getVideoDataFromCard(card) {
      let title = card.querySelector("#video-title")?.textContent.trim() ?? "";
      if (!title) {
        for (const link of card.querySelectorAll("a[href]")) {
          if (YouTubeGroupsWatched.extractVideoId(link.getAttribute("href"))) {
            title =
              link.getAttribute("title")?.trim() || link.textContent.trim();
            break;
          }
        }
      }

      return {
        id: findVideoId(card),
        title,
        channelName: getChannelFromCard(card)?.name ?? "",
      };
    }

    const WATCH_RELATED_SELECTOR =
      "#related, ytd-watch-next-secondary-results-renderer";

    // Un control por tarjeta; es idempotente porque insertarlo provoca una
    // mutación que vuelve a programar la tarjeta.
    function ensureChannelControl(card) {
      const pageType = YouTubeGroupsPages.getPageType(window.location.pathname);
      if (
        !card.isConnected ||
        !YouTubeGroupsPages.shouldShowCardControls(pageType)
      ) {
        return;
      }

      const isWatch = pageType === "watch";
      if (isWatch && !card.closest(WATCH_RELATED_SELECTOR)) {
        return;
      }

      const thumbHost = card.querySelector(
        "ytd-thumbnail, yt-thumbnail-view-model",
      );
      // La columna puede estar dentro de la vista previa (ADR 0053)
      const existing =
        card.querySelector(".youtube-groups__subscription-control") ||
        (movedCard === card ? movedControl : null);
      if (existing) {
        // Si la miniatura apareció después, el control pasa a ella
        if (
          thumbHost &&
          !existing.classList.contains(
            "youtube-groups__card-actions--overlay",
          ) &&
          existing.querySelector(".youtube-groups__watched-button")
        ) {
          placeControlOnCard(card, existing);
        }
        // El canal puede identificarse después de crear el control
        const addButton = existing.querySelector(
          ".youtube-groups__subscription-add-button",
        );
        if (isWatch && addButton) {
          updateAddButtonAvailability(card, addButton);
        }
        return;
      }

      const channelLink = findChannelLink(card);
      if (isWatch) {
        const compact = createSubscriptionChannelControl(card, {
          compact: true,
        });
        if (thumbHost) {
          placeControlOnCard(card, compact);
        } else if (channelLink) {
          channelLink.insertAdjacentElement("afterend", compact);
        } else {
          (
            card.querySelector("yt-lockup-metadata-view-model") || card
          ).appendChild(compact);
        }
        return;
      }

      if (!channelLink) {
        return;
      }

      const control = createSubscriptionChannelControl(card);
      if (thumbHost) {
        placeControlOnCard(card, control);
        return;
      }

      // Respaldo sin miniatura: tras el nombre del canal, en línea propia.
      const anchor =
        (pageType === "search" && channelLink.closest("ytd-channel-name")) ||
        channelLink;

      anchor.insertAdjacentElement("afterend", control);
    }

    /**
     * Coloca el control como columna superpuesta a la esquina de la miniatura,
     * pero hija de la tarjeta, fuera de la miniatura y de su enlace (ADR 0053).
     * @param {Element} card Tarjeta de vídeo.
     * @param {HTMLElement} control Control de la tarjeta.
     */
    function placeControlOnCard(card, control) {
      card.setAttribute("data-youtube-groups-actions-host", "");
      control.classList.add("youtube-groups__card-actions--overlay");
      card.appendChild(control);
    }

    // La vista previa de YouTube se pinta en la capa superior del navegador y
    // ningún z-index la supera: mientras está activa sobre una tarjeta, la
    // columna se mueve dentro de ella y luego vuelve (ADR 0053).
    const PREVIEW_SELECTOR = "ytd-video-preview";
    const PREVIEW_CLASS = "youtube-groups__card-actions--in-preview";
    const PREVIEW_HOST_ATTRIBUTE = "data-youtube-groups-preview-host";
    let previewWatchStarted = false;
    let previewObserver = null;
    let observedPreview = null;
    let previewSyncScheduled = false;
    let movedControl = null;
    let movedCard = null;
    let markedPreviewHost = null;

    // Rectángulo de la vista previa si está visible; si no, null
    function getActivePreviewRect(preview) {
      if (preview.hidden || preview.hasAttribute("hidden")) {
        return null;
      }
      if (window.getComputedStyle(preview).display === "none") {
        return null;
      }
      const rect = preview.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0 ? rect : null;
    }

    // Tarjeta con columna que contiene el centro del rectángulo
    function findCardWithActionsUnder(rect) {
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      for (const card of document.querySelectorAll(
        "[data-youtube-groups-actions-host]",
      )) {
        const box = card.getBoundingClientRect();
        if (
          x >= box.left &&
          x <= box.right &&
          y >= box.top &&
          y <= box.bottom
        ) {
          return card;
        }
      }
      return null;
    }

    function returnControlToCard() {
      if (!movedControl) {
        return;
      }
      movedControl.classList.remove(PREVIEW_CLASS);
      movedCard.appendChild(movedControl);
      markedPreviewHost?.removeAttribute(PREVIEW_HOST_ATTRIBUTE);
      markedPreviewHost = null;
      movedControl = null;
      movedCard = null;
    }

    function syncPreviewControl() {
      previewSyncScheduled = false;
      const preview = document.querySelector(PREVIEW_SELECTOR);
      if (!preview) {
        returnControlToCard();
        return;
      }
      if (preview !== observedPreview) {
        previewObserver?.disconnect();
        observedPreview = preview;
        previewObserver = new MutationObserver(scheduleSyncPreview);
        previewObserver.observe(preview, { attributes: true });
      }

      const rect = getActivePreviewRect(preview);
      const card = rect ? findCardWithActionsUnder(rect) : null;
      if (
        movedControl &&
        movedCard === card &&
        preview.contains(movedControl)
      ) {
        return;
      }
      // La columna vuelve a su tarjeta en cuanto termina la vista previa, haya
      // o no un desplegable abierto (vive en document.body; ADR 0053)
      returnControlToCard();
      if (!card) {
        return;
      }
      const control = Array.from(card.children).find(
        (child) =>
          child.classList.contains("youtube-groups__subscription-control") &&
          child.classList.contains("youtube-groups__card-actions--overlay"),
      );
      if (!control) {
        return;
      }
      if (window.getComputedStyle(preview).position === "static") {
        preview.setAttribute(PREVIEW_HOST_ATTRIBUTE, "");
        markedPreviewHost = preview;
      }
      control.classList.add(PREVIEW_CLASS);
      preview.appendChild(control);
      movedControl = control;
      movedCard = card;
    }

    function scheduleSyncPreview() {
      if (previewSyncScheduled) {
        return;
      }
      previewSyncScheduled = true;
      window.requestAnimationFrame(syncPreviewControl);
    }

    function startPreviewWatch() {
      if (previewWatchStarted) {
        return;
      }
      previewWatchStarted = true;
      document.addEventListener("mouseover", scheduleSyncPreview, true);
      // Cerrar un desplegable (Cancelar, Guardar...) recalcula el estado
      document.addEventListener("click", scheduleSyncPreview, true);
    }

    const CHANNEL_RESULT_SELECTOR = "ytd-channel-renderer";

    // URL del primer enlace de canal de un resultado de canal (o null)
    function getChannelResultUrl(card) {
      for (const link of card.querySelectorAll("a[href]")) {
        const url = normalizeChannelUrl(link.href);
        if (url) {
          return url;
        }
      }
      return null;
    }

    // Control "Añadir a grupo" en un resultado de canal de la búsqueda;
    // idempotente por el mismo motivo que ensureChannelControl.
    function ensureChannelResultControl(card) {
      const pageType = YouTubeGroupsPages.getPageType(window.location.pathname);
      if (
        !card.isConnected ||
        pageType !== "search" ||
        card.querySelector(".youtube-groups__subscription-control")
      ) {
        return;
      }

      const url = getChannelResultUrl(card);

      const nameElement =
        card.querySelector("ytd-channel-name #text") ||
        card.querySelector("#channel-title");
      const name = nameElement?.textContent.trim();
      if (!url || !name) {
        return;
      }

      const container = card.querySelector("#info") || card;
      container.appendChild(
        createSubscriptionChannelControl(card, {
          videoButtons: false,
          channel: { name, url },
        }),
      );
    }

    const CURRENT_VIDEO_OWNER_SELECTOR =
      "ytd-watch-metadata #owner, ytd-video-owner-renderer";

    const SHORTS_OWNER_SELECTOR = "ytd-reel-video-renderer[is-active]";

    /**
     * Canal del vídeo actual: en /watch, el propietario; en /shorts, el del
     * Short activo.
     * @returns {{name: string, url: string}|null}
     */
    function getCurrentVideoChannel() {
      const pageType = YouTubeGroupsPages.getPageType(window.location.pathname);
      if (pageType !== "watch" && pageType !== "shorts") {
        return null;
      }

      const owner = document.querySelector(
        pageType === "shorts"
          ? SHORTS_OWNER_SELECTOR
          : CURRENT_VIDEO_OWNER_SELECTOR,
      );
      return owner ? getChannelFromCard(owner) : null;
    }

    /**
     * Recalcula el índice de canales por nombre; si cambia, reprograma las
     * tarjetas que aún no tienen canal identificado.
     * @param {Array<Object>} groups - Árbol de grupos.
     * @param {Array<{name: string, url: string}>} [extraChannels] - Canales
     *   que no están en grupos (los ocultos).
     */
    function refreshChannelNameIndex(groups, extraChannels = []) {
      const next = YouTubeGroups.buildChannelNameIndex(groups, extraChannels);
      const changed =
        next.size !== channelNameIndex.size ||
        [...next].some(([name, url]) => channelNameIndex.get(name) !== url);
      channelNameIndex = next;
      if (!changed) {
        return;
      }
      for (const card of document.querySelectorAll(VIDEO_CARD_SELECTOR)) {
        const known = detectedCards.get(card);
        if (known && known.link === null) {
          detectedCards.delete(card);
        }
        if (!detectedCards.has(card)) {
          scheduleCard(card);
        }
      }
    }

    const STRIPE_CLASS = "youtube-groups--group-stripe";
    const STRIPE_PROPERTY = "--yg-group-stripe";

    /**
     * Pinta (o quita) la línea de color del grupo en una tarjeta de
     * suscripciones. Solo escribe en el DOM si el valor cambia.
     * @param {Element} card - Tarjeta de vídeo.
     */
    function applyGroupStripe(card) {
      let value = "";
      const url = card.dataset.youtubeGroupsChannelUrl;
      if (
        url &&
        YouTubeGroupsPages.getPageType(window.location.pathname) ===
          "subscriptions"
      ) {
        value = YouTubeGroups.getStripeBackground(
          channelColorIndex.get(YouTubeGroups.getChannelKey(url)) ?? [],
        );
      }

      if (value) {
        if (card.style.getPropertyValue(STRIPE_PROPERTY) !== value) {
          card.style.setProperty(STRIPE_PROPERTY, value);
        }
        if (!card.classList.contains(STRIPE_CLASS)) {
          card.classList.add(STRIPE_CLASS);
        }
      } else {
        if (card.style.getPropertyValue(STRIPE_PROPERTY) !== "") {
          card.style.removeProperty(STRIPE_PROPERTY);
        }
        if (card.classList.contains(STRIPE_CLASS)) {
          card.classList.remove(STRIPE_CLASS);
        }
      }
    }

    /**
     * Recalcula el índice de colores por canal; si cambia, reaplica la línea
     * a todas las tarjetas sin reprogramarlas.
     * @param {Array<Object>} groups - Árbol de grupos.
     */
    function refreshChannelColorIndex(groups) {
      const next = YouTubeGroups.buildChannelColorIndex(groups);
      const changed =
        next.size !== channelColorIndex.size ||
        [...next].some(([key, colors]) => {
          const previous = channelColorIndex.get(key);
          return (
            !previous ||
            previous.length !== colors.length ||
            previous.some((color, i) => color !== colors[i])
          );
        });
      channelColorIndex = next;
      if (!changed) {
        return;
      }
      for (const card of document.querySelectorAll(VIDEO_CARD_SELECTOR)) {
        applyGroupStripe(card);
      }
    }

    function detectCard(card) {
      if (!card.isConnected) {
        return;
      }

      // Saltar la tarjeta si su enlace de canal sigue siendo el mismo, o, si no
      // tenía enlace, si sigue sin tenerlo y el vídeo no ha cambiado
      const known = detectedCards.get(card);
      const videoId = card.getAttribute(VIDEO_ID_ATTRIBUTE);
      const link = findChannelLink(card);
      if (known) {
        if (known.link === null) {
          if (link === null && known.videoId === videoId) {
            return;
          }
        } else if (
          card.contains(known.link) &&
          known.link.href === known.href
        ) {
          return;
        }
      }

      let channel = null;
      if (link) {
        channel = {
          name: getChannelName(link),
          url: normalizeChannelUrl(link.href),
        };
        detectedCards.set(card, { link, href: link.href });
      } else {
        const pageChannelUrl =
          YouTubeGroupsPages.getPageType(window.location.pathname) === "channel"
            ? YouTubeGroupsPages.getChannelUrlFromPath(
                window.location.pathname,
                window.location.origin,
              )
            : null;
        if (pageChannelUrl) {
          // En páginas de canal las tarjetas son del canal de la página
          const name = pageChannelUrl.replace(
            /^[^/]+:\/\/[^/]+\/(?:@|(?:channel|c|user)\/)/,
            "",
          );
          let decoded = name;
          try {
            decoded = decodeURIComponent(name);
          } catch {
            // Se deja sin decodificar
          }
          channel = { name: decoded, url: pageChannelUrl };
        } else {
          // Sin enlace: se busca por nombre entre los canales guardados
          channel = YouTubeGroups.matchChannelByTexts(
            channelNameIndex,
            getChannelTexts(card),
          );
        }
        detectedCards.set(card, { link: null, videoId, channel });
      }

      if (!channel) {
        // La tarjeta no tiene canal: borrar los datos del anterior
        delete card.dataset.youtubeGroupsChannelName;
        delete card.dataset.youtubeGroupsChannelUrl;
        applyCardVisibility(card);
        return;
      }

      if (card.dataset.youtubeGroupsChannelName !== channel.name) {
        card.dataset.youtubeGroupsChannelName = channel.name;
      }
      if (card.dataset.youtubeGroupsChannelUrl !== channel.url) {
        card.dataset.youtubeGroupsChannelUrl = channel.url;
      }

      // La visibilidad se aplica en cuanto se detecta la tarjeta
      applyCardVisibility(card);
    }

    /**
     * Indica si una tarjeta pasa el filtro activo (ver
     * `YouTubeGroupsVisibility.matchesGroupFilter`). Con grupo activo, una
     * tarjeta con vídeo pero sin canal identificado no pasa.
     * @param {Element} card - Tarjeta de vídeo.
     * @returns {boolean}
     */
    function cardMatchesFilter(card) {
      return YouTubeGroupsVisibility.matchesGroupFilter({
        hasFilter: ctx.state.activeSelection.length > 0,
        channelUrls: ctx.state.activeSelectionUrls,
        channelUrl: card.dataset.youtubeGroupsChannelUrl,
        hasVideoId: card.hasAttribute(VIDEO_ID_ATTRIBUTE),
        exclude: ctx.state.activeSelectionExclude === true,
      });
    }

    /** Caché tarjeta -> { videoId, metadata } de los metadatos ya leídos. */
    const cardMetadataCache = new WeakMap();

    /**
     * Lee los textos visibles de una tarjeta: los `span` y `div` sin hijos
     * elemento, con 1 a 60 caracteres, fuera del título y fuera de los nodos
     * añadidos por la extensión.
     * @param {Element} card - Tarjeta de vídeo.
     * @returns {string[]} Textos recortados.
     */
    function getCardTexts(card, root = card) {
      const texts = [];
      for (const element of root.querySelectorAll("span, div")) {
        if (
          element.children.length > 0 ||
          element.closest('h3, #video-title, [class*="youtube-groups__"]')
        ) {
          continue;
        }
        const text = (element.textContent ?? "").trim();
        if (text.length >= 1 && text.length <= 60) {
          texts.push(text);
        }
      }
      return texts;
    }

    /** Zona de la tarjeta donde YouTube pinta el canal y los metadatos. */
    const CHANNEL_TEXT_SCOPE_SELECTOR =
      "yt-content-metadata-view-model, #metadata, #byline-container";

    /**
     * Textos de la zona de metadatos de la tarjeta, para buscar el canal por
     * nombre. Sin esa zona no hay textos (no se busca por nombre).
     * @param {Element} card - Tarjeta de vídeo.
     * @returns {string[]} Textos recortados.
     */
    function getChannelTexts(card) {
      const scope = card.querySelector(CHANNEL_TEXT_SCOPE_SELECTOR);
      return scope ? getCardTexts(card, scope) : [];
    }

    /**
     * Devuelve los metadatos de una tarjeta, con caché por ID de vídeo. Se
     * vuelven a leer mientras falte algún dato (YouTube pinta la duración tarde).
     * @param {Element} card - Tarjeta de vídeo.
     * @returns {{duration: number|null, age: number|null, views: number|null}}
     */
    function getCardMetadata(card) {
      const videoId = card.getAttribute(VIDEO_ID_ATTRIBUTE);
      const cached = cardMetadataCache.get(card);
      if (cached && cached.videoId === videoId) {
        return cached.metadata;
      }
      const metadata = YouTubeGroupsMetadata.extractCardMetadata(
        getCardTexts(card),
      );
      const complete = Object.values(metadata).every((value) => value !== null);
      if (complete) {
        cardMetadataCache.set(card, { videoId, metadata });
      } else {
        cardMetadataCache.delete(card);
      }
      return metadata;
    }

    /**
     * Indica si una tarjeta pasa los filtros avanzados (sin filtros, pasa).
     * @param {Element} card - Tarjeta de vídeo.
     * @returns {boolean}
     */
    function cardMatchesAdvancedFilters(card) {
      if (!YouTubeGroupsMetadata.hasActiveFilters(ctx.state.advancedFilters)) {
        return true;
      }
      return YouTubeGroupsMetadata.matchesAdvancedFilters(
        getCardMetadata(card),
        ctx.state.advancedFilters,
      );
    }

    /**
     * Único punto que pinta la visibilidad de una tarjeta: combina filtro,
     * visto y ajustes, y alterna las clases `hidden` y `dimmed`.
     * @param {Element} card - Tarjeta de vídeo.
     */
    function applyCardVisibility(card) {
      const pageType = YouTubeGroupsPages.getPageType(window.location.pathname);
      const isHiddenChannel =
        YouTubeGroupsPages.shouldHideChannels(pageType) &&
        YouTubeGroupsHiddenChannels.isChannelHidden(
          ctx.state.hiddenChannelKeys ?? new Set(),
          card.dataset.youtubeGroupsChannelUrl,
        );
      const visibility = YouTubeGroupsVisibility.getCardVisibility(
        {
          matchesFilter:
            cardMatchesFilter(card) && cardMatchesAdvancedFilters(card),
          isWatched: card.classList.contains(WATCHED_CLASS),
          isHiddenChannel,
        },
        ctx.state.settings,
      );
      card.classList.toggle("youtube-groups--hidden", visibility === "hidden");
      card.classList.toggle("youtube-groups--dimmed", visibility === "dimmed");
    }

    function showAllVideoCards() {
      applyVisibilityToAllCards();
    }

    function filterAllDetectedCards() {
      applyVisibilityToAllCards();
    }

    function scheduleCard(card) {
      if (card instanceof Element) {
        pendingCards.add(card);
      }

      if (!processingScheduled) {
        processingScheduled = true;
        requestAnimationFrame(processPendingCards);
      }
    }

    // Anota el avatar de la tarjeta; un fallo del recolector no debe dejar
    // tarjetas sin controles. `?.`: los tests de tarjetas no crean avatares.
    function noteCardAvatar(card, url) {
      try {
        ctx.avatars?.noteCard(card, url);
      } catch (error) {
        console.error("[ChannelTree] No se pudo anotar el avatar", error);
      }
    }

    // Igual que noteCardAvatar: un fallo no debe dejar tarjetas sin controles.
    function noteCardSubscription(card, url) {
      try {
        ctx.subscriptions?.noteChannelCard(card, url);
      } catch (error) {
        console.error("[ChannelTree] No se pudo anotar la suscripción", error);
      }
    }

    // Anota el vídeo para el recuento de nuevos; la edad solo se lee si hace
    // falta. Un fallo no debe dejar tarjetas sin controles.
    function noteCardNewVideo(card) {
      try {
        ctx.newVideos?.noteVideo(
          card.getAttribute(VIDEO_ID_ATTRIBUTE),
          card.dataset.youtubeGroupsChannelUrl,
          () => getCardMetadata(card).age,
        );
      } catch (error) {
        console.error("[ChannelTree] No se pudo anotar el vídeo nuevo", error);
      }
    }

    const SHORTS_CARD_SELECTOR = [
      "ytd-reel-item-renderer",
      "ytm-shorts-lockup-view-model",
      "ytm-shorts-lockup-view-model-v2",
    ].join(",");
    const NEW_BADGE_CLASS = "youtube-groups__new-badge";
    const NEW_HOST_CLASS = "youtube-groups__new-host";

    /**
     * Pone o quita la marca "Nuevo" de la miniatura de la tarjeta (ADR 0043).
     * Idempotente: si ya está al día no escribe nada, porque tocar el DOM
     * provoca una mutación que vuelve a programar la tarjeta.
     * @param {Element} card - Tarjeta de vídeo.
     */
    function applyNewVideoBadge(card) {
      const existing = card.querySelector(`.${NEW_BADGE_CLASS}`);
      const videoId = card.getAttribute(VIDEO_ID_ATTRIBUTE);
      const thumbHost = card.isConnected
        ? card.querySelector("ytd-thumbnail, yt-thumbnail-view-model")
        : null;
      const applies =
        Boolean(videoId && thumbHost) &&
        !card.matches(SHORTS_CARD_SELECTOR) &&
        !card.querySelector(SHORTS_CARD_SELECTOR) &&
        YouTubeGroupsPages.shouldNoteNewVideos(
          YouTubeGroupsPages.getPageType(window.location.pathname),
        ) &&
        ctx.state.settings?.showNewBadge !== false &&
        Boolean(ctx.state.newVideoIds?.has(videoId));

      if (!applies) {
        existing?.remove();
        return;
      }

      if (
        existing &&
        existing.parentElement === thumbHost &&
        existing.dataset.videoId === videoId
      ) {
        return;
      }

      const badge = existing ?? document.createElement("span");
      badge.className = NEW_BADGE_CLASS;
      badge.dataset.videoId = videoId;
      badge.textContent = "Nuevo";
      thumbHost.classList.add(NEW_HOST_CLASS);
      thumbHost.append(badge);
    }

    /** Aplica la marca "Nuevo" a todas las tarjetas de vídeo del documento. */
    function applyNewVideoBadgesToAllCards() {
      for (const card of document.querySelectorAll(VIDEO_CARD_SELECTOR)) {
        applyNewVideoBadge(card);
      }
    }

    // Anota la antigüedad del vídeo para la actividad de canales (ADR 0023).
    function noteCardActivity(card) {
      try {
        ctx.activity?.noteVideo(
          card.getAttribute(VIDEO_ID_ATTRIBUTE),
          card.dataset.youtubeGroupsChannelUrl,
          () => getCardMetadata(card).age,
        );
      } catch (error) {
        console.error(
          "[ChannelTree] No se pudo anotar la actividad del canal",
          error,
        );
      }
    }

    function processPendingCards() {
      processingScheduled = false;
      for (const card of pendingCards) {
        if (card.matches(CHANNEL_RESULT_SELECTOR)) {
          ensureChannelResultControl(card);
          const channelUrl = getChannelResultUrl(card);
          noteCardAvatar(card, channelUrl);
          noteCardSubscription(card, channelUrl);
          continue;
        }

        // Primero el ID de vídeo: el filtro de detectCard lo necesita al día
        ctx.watched.applyWatchedToCard(card);
        detectCard(card);
        applyGroupStripe(card);
        ensureChannelControl(card);
        noteCardAvatar(card, card.dataset.youtubeGroupsChannelUrl);
        noteCardNewVideo(card);
        applyNewVideoBadge(card);
        noteCardActivity(card);
      }

      pendingCards.clear();
    }

    function scheduleCardsIn(node) {
      if (!(node instanceof Element)) {
        return;
      }

      scheduleContainingCard(node);
      if (node.localName === PREVIEW_SELECTOR) {
        scheduleSyncPreview();
      }

      const cardSelector = `${VIDEO_CARD_SELECTOR}, ${CHANNEL_RESULT_SELECTOR}`;

      if (node.matches(cardSelector)) {
        scheduleCard(node);
      }

      for (const card of node.querySelectorAll(cardSelector)) {
        scheduleCard(card);
      }
    }

    function scheduleContainingCard(element) {
      const containingCard = element.closest(
        `${VIDEO_CARD_SELECTOR}, ${CHANNEL_RESULT_SELECTOR}`,
      );
      if (containingCard) {
        scheduleCard(containingCard);
      }
    }

    function scanDocument() {
      startPreviewWatch();
      scheduleCardsIn(document.documentElement);
    }

    function nodeBelongsToCurrentVideoOwner(node) {
      return (
        node instanceof Element &&
        (node.matches(CURRENT_VIDEO_OWNER_SELECTOR) ||
          node.closest(CURRENT_VIDEO_OWNER_SELECTOR) ||
          node.querySelector(CURRENT_VIDEO_OWNER_SELECTOR))
      );
    }

    /**
     * Olvida las tarjetas ya detectadas para que `scanDocument` las procese
     * de nuevo (YouTube reutiliza tarjetas entre navegaciones internas).
     */
    function resetDetectedCards() {
      detectedCards = new WeakMap();
    }

    return Object.freeze({
      VIDEO_CARD_SELECTOR,
      WATCHED_CLASS,
      VIDEO_ID_ATTRIBUTE,
      applyVisibilityToAllCards,
      applyNewVideoBadgesToAllCards,
      findVideoId,
      getChannelFromCard,
      getChannelResultUrl,
      getCurrentVideoChannel,
      refreshChannelNameIndex,
      refreshChannelColorIndex,
      applyCardVisibility,
      showAllVideoCards,
      filterAllDetectedCards,
      scheduleCardsIn,
      scheduleContainingCard,
      scanDocument,
      nodeBelongsToCurrentVideoOwner,
      resetDetectedCards,
    });
  }

  return Object.freeze({ create });
})();
