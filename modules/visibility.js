// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Javier López Diego

const YouTubeGroupsVisibility = (() => {
  /**
   * Decide cómo se ve una tarjeta. Ocultar gana a atenuar, y un canal oculto
   * gana a todo lo demás.
   *
   * @param {{matchesFilter: boolean, isWatched: boolean, isHiddenChannel?: boolean}} state - Estado de la tarjeta.
   * @param {{watchedMode: string, outsideMode: string}} settings - Ajustes normalizados.
   * @returns {"visible"|"dimmed"|"hidden"}
   */
  function getCardVisibility(
    { matchesFilter, isWatched, isHiddenChannel = false },
    settings,
  ) {
    if (isHiddenChannel) {
      return "hidden";
    }
    if (!matchesFilter && settings.outsideMode === "hide") {
      return "hidden";
    }
    if (isWatched && settings.watchedMode === "hide") {
      return "hidden";
    }
    if (!matchesFilter) {
      return "dimmed";
    }
    if (isWatched && settings.watchedMode === "dim") {
      return "dimmed";
    }
    return "visible";
  }

  /**
   * Indica si una tarjeta pasa el filtro de la selección. Sin selección o con
   * los canales aún cargando, pasa. Con canal, depende de su pertenencia. Sin
   * canal, no pasa si la tarjeta ya tiene ID de vídeo (ya está pintada).
   * Con `exclude`, el conjunto son claves de canal (getChannelKey) y pasa el
   * canal que NO está en él.
   *
   * @param {{hasFilter: boolean, channelUrls: (Set<string>|null), channelUrl: (string|null|undefined), hasVideoId: boolean, exclude?: boolean}} state - Estado.
   * @returns {boolean}
   */
  function matchesGroupFilter({
    hasFilter,
    channelUrls,
    channelUrl,
    hasVideoId,
    exclude = false,
  }) {
    if (!hasFilter || channelUrls === null) {
      return true;
    }
    if (channelUrl) {
      if (exclude) {
        return !channelUrls.has(YouTubeGroups.getChannelKey(channelUrl));
      }
      return channelUrls.has(channelUrl);
    }
    return !hasVideoId;
  }

  /**
   * Indica si la selección no puede mostrar ningún vídeo: es un grupo sin
   * canales, ya leído, y lo que queda fuera del filtro se oculta.
   *
   * @param {{hasFilter: boolean, channelUrls: (Set<string>|null), exclude?: boolean}} state - Estado.
   * @param {{outsideMode: string}} settings - Ajustes normalizados.
   * @returns {boolean}
   */
  function isEmptyGroupFilter(
    { hasFilter, channelUrls, exclude = false },
    settings,
  ) {
    return (
      hasFilter &&
      channelUrls !== null &&
      channelUrls.size === 0 &&
      !exclude &&
      settings.outsideMode === "hide"
    );
  }

  return { getCardVisibility, matchesGroupFilter, isEmptyGroupFilter };
})();
