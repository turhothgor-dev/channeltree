// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Javier López Diego

/**
 * Sincronización de los vídeos vistos y de los datos del contador de nuevos
 * (ADR 0058). Sin DOM; solo se carga en el fondo, tras sync.js y new-videos.js.
 *
 * La réplica va en partes (`ygActivity:*`) que se fusionan por separado: aquí
 * no gana el último en escribir, como en los grupos (ADR 0028).
 */
const YouTubeGroupsActivitySync = (() => {
  const PREFIX = YouTubeGroupsSync.ACTIVITY_PREFIX;
  const WATCHED_PARTS = 4;
  const VIDEO_PARTS = 4;
  const VISITS_KEY = `${PREFIX}a`;
  const PART_COUNT = WATCHED_PARTS + VIDEO_PARTS + 1;
  const DAY_MS = 24 * 60 * 60 * 1000;
  const MAX_VIDEO_AGE_MS = 30 * DAY_MS;
  const YOUTUBE_ORIGIN = "https://www.youtube.com";
  /** Un visto: "1" o "0", el id (11) y la marca de tiempo en base 36 (8). */
  const WATCHED_ENTRY = /^([01])([A-Za-z0-9_-]{11})([0-9a-z]{8})$/;
  const WATCHED_ENTRY_LENGTH = 20;
  const MAX_TIME = 36 ** 8 - 1;

  function isPlainObject(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value);
  }

  function isTime(value) {
    return Number.isInteger(value) && value >= 0 && value <= MAX_TIME;
  }

  /** Parte (0 a `count` - 1) que le toca siempre a un vídeo. */
  function getPart(videoId, count) {
    let sum = 0;
    for (const char of videoId) {
      sum += char.charCodeAt(0);
    }
    return sum % count;
  }

  /**
   * Serializa los vistos en un texto compacto, ordenados por id.
   * @param {Map<string, {watched: boolean, at: number}>} entries Vistos y desmarcados.
   * @returns {string}
   */
  function encodeWatched(entries) {
    return [...entries.keys()]
      .sort()
      .map((id) => {
        const { watched, at } = entries.get(id);
        return `${watched ? "1" : "0"}${id}${at.toString(36).padStart(8, "0")}`;
      })
      .join("");
  }

  /**
   * Interpreta lo escrito por `encodeWatched`; descarta lo que no sea válido.
   * @param {*} text Texto guardado.
   * @returns {Map<string, {watched: boolean, at: number}>}
   */
  function decodeWatched(text) {
    const entries = new Map();
    if (typeof text !== "string") {
      return entries;
    }
    for (let i = 0; i < text.length; i += WATCHED_ENTRY_LENGTH) {
      const match = WATCHED_ENTRY.exec(text.slice(i, i + WATCHED_ENTRY_LENGTH));
      if (match) {
        entries.set(match[2], {
          watched: match[1] === "1",
          at: parseInt(match[3], 36),
        });
      }
    }
    return entries;
  }

  /** El cambio más reciente de un visto; a igualdad de tiempo, visto. */
  function pickWatched(a, b) {
    if (a.at !== b.at) {
      return a.at > b.at ? a : b;
    }
    return a.watched ? a : b;
  }

  /**
   * Fusiona los vistos locales con los recibidos. Lo que difiere de `base` (lo
   * último sincronizado) es un cambio hecho en este equipo, también desmarcar.
   * Sin `base` es la primera vez: los vistos de este equipo no se quitan.
   * No muta las entradas.
   * @param {Object} videos Vistos locales (id -> `{ watchedAt }`).
   * @param {Map} base Lo último sincronizado por este equipo.
   * @param {Map} remote Lo recibido.
   * @param {number} now Marca de tiempo en ms.
   * @returns {{entries: Map, videos: Object, applied: Set<string>}} Entradas
   *   fusionadas, vistos locales resultantes e ids que cambian en local.
   */
  function mergeWatched(videos, base, remote, now) {
    const entries = new Map();
    const watchedAt = (id) => {
      const at = Math.floor(Number(videos[id]?.watchedAt));
      return isTime(at) ? at : 0;
    };

    for (const id of Object.keys(videos)) {
      if (YouTubeGroupsWatched.isValidVideoId(id)) {
        entries.set(id, { watched: true, at: watchedAt(id) });
      }
    }
    for (const [id, known] of base) {
      const watched = entries.has(id);
      entries.set(
        id,
        watched === known.watched
          ? known
          : {
              watched,
              at: Math.max(watched ? watchedAt(id) : now, known.at + 1),
            },
      );
    }
    for (const [id, received] of remote) {
      const own = entries.get(id);
      if (own && base.size === 0 && !received.watched) {
        entries.set(id, {
          watched: true,
          at: Math.max(own.at, received.at + 1),
        });
      } else {
        entries.set(id, own ? pickWatched(own, received) : received);
      }
    }

    const next = { ...videos };
    const applied = new Set();
    for (const [id, { watched, at }] of entries) {
      if (watched !== Object.hasOwn(videos, id)) {
        applied.add(id);
        if (watched) {
          next[id] = { watchedAt: at };
        } else {
          delete next[id];
        }
      }
    }
    return { entries, videos: next, applied };
  }

  /** Observación más antigua de un mismo vídeo; a igualdad, la publicada antes. */
  function pickVideo(a, b) {
    if (a.seenAt !== b.seenAt) {
      return a.seenAt < b.seenAt ? a : b;
    }
    return a.publishedBefore <= b.publishedBefore ? a : b;
  }

  function isSameVideo(a, b) {
    return (
      Boolean(a) &&
      Boolean(b) &&
      a.channel === b.channel &&
      a.seenAt === b.seenAt &&
      a.publishedBefore === b.publishedBefore
    );
  }

  /**
   * Reconocimiento más antiguo de los grupos que contienen cada canal,
   * directamente o en un subgrupo: un vídeo posterior cuenta para alguno.
   * @param {{since: (number|null), visits: Object}} state Estado.
   * @param {Array} groups Árbol de grupos.
   * @returns {Map<string, number>} Clave de canal -> ms.
   */
  function getOldestAcks(state, groups) {
    const { since, visits } = state;
    const acks = new Map();
    const visit = (group, inherited) => {
      const ack = Math.min(
        inherited,
        YouTubeGroupsNewVideos.getGroupAck({ since, visits }, group.id),
      );
      for (const channel of group.channels || []) {
        const key = YouTubeGroups.getChannelKey(channel.url);
        acks.set(key, Math.min(acks.get(key) ?? Infinity, ack));
      }
      for (const child of group.subgroups || []) {
        visit(child, ack);
      }
    };
    for (const group of groups) {
      visit(group, Infinity);
    }
    return acks;
  }

  /**
   * Fusiona el estado local de vídeos nuevos con el recibido. No muta la entrada.
   * @param {*} stored Estado local.
   * @param {{since: (number|null), visits: Object, videos: Map}} remote Lo recibido.
   * @param {{groups: Array, watched: Object, now: number}} options
   * @returns {{state: Object, changed: boolean, visits: Object, videos: Map}}
   *   Estado local resultante, si cambia, y lo que debe tener la réplica.
   */
  function mergeNewVideos(stored, remote, { groups, watched, now }) {
    const state = YouTubeGroupsNewVideos.normalizeNewVideos(stored);
    const before = JSON.stringify(state);
    const groupIds = new Set(
      YouTubeGroups.flattenGroups(groups).map((group) => group.id),
    );

    if (remote.since !== null) {
      state.since =
        state.since === null
          ? remote.since
          : Math.min(state.since, remote.since);
    }

    const visits = {};
    for (const [id, ms] of Object.entries(remote.visits)) {
      if (groupIds.has(id)) {
        state.visits[id] = Math.max(state.visits[id] ?? 0, ms);
      } else {
        // De un grupo que aún no ha llegado a este equipo: se conserva.
        visits[id] = ms;
      }
    }
    for (const [id, ms] of Object.entries(state.visits)) {
      if (groupIds.has(id) && isTime(Math.floor(ms)) && ms <= now + DAY_MS) {
        visits[id] = Math.floor(ms);
      }
    }

    const acks = getOldestAcks(state, groups);
    const isNew = (id, entry) =>
      acks.has(entry.channel) &&
      YouTubeGroupsNewVideos.getNewVideoStatus(
        id,
        entry,
        acks.get(entry.channel),
        watched,
      ) === "new";
    // Los mismos límites que `readRemote`: lo que otro equipo descartaría no se envía.
    const isRecent = (entry) =>
      entry.seenAt >= now - MAX_VIDEO_AGE_MS &&
      entry.seenAt <= now + DAY_MS &&
      isTime(Math.floor(entry.publishedBefore));

    const videos = new Map();
    for (const [id, received] of remote.videos) {
      if (Object.hasOwn(watched, id) || !isRecent(received)) {
        continue;
      }
      const own = state.videos[id];
      const merged =
        own && own.publishedBefore !== null
          ? pickVideo(own, received)
          : received;
      if (acks.has(merged.channel)) {
        state.videos[id] = { ...merged };
      }
      // Ya no es nuevo aquí: sobra en la réplica, salvo que la corrija.
      if (
        !acks.has(merged.channel) ||
        isNew(id, merged) ||
        !isSameVideo(merged, received)
      ) {
        videos.set(id, merged);
      }
    }
    for (const [id, entry] of Object.entries(state.videos)) {
      if (!remote.videos.has(id) && isRecent(entry) && isNew(id, entry)) {
        videos.set(id, entry);
      }
    }

    return {
      state,
      changed: JSON.stringify(state) !== before,
      visits,
      videos,
    };
  }

  /** Vídeo de la réplica (`[canal, visto en el feed, publicado antes de]`), o null. */
  function parseVideo(value) {
    if (!Array.isArray(value) || typeof value[0] !== "string") {
      return null;
    }
    const channel = value[0].startsWith("/")
      ? `${YOUTUBE_ORIGIN}${value[0]}`
      : value[0];
    const [, seenAt, publishedBefore] = value;
    return isTime(seenAt) && isTime(publishedBefore)
      ? { channel, seenAt, publishedBefore }
      : null;
  }

  function serializeVideo({ channel, seenAt, publishedBefore }) {
    return [
      channel.startsWith(`${YOUTUBE_ORIGIN}/`)
        ? channel.slice(YOUTUBE_ORIGIN.length)
        : channel,
      Math.floor(seenAt),
      Math.floor(publishedBefore),
    ];
  }

  /**
   * Lee y valida las partes de un volcado de storage.sync.
   * @param {Object} all Resultado de `sync.get(null)`.
   * @param {number} now Marca de tiempo en ms; se descartan las visitas y los
   *   vídeos que van más de un día por delante.
   * @returns {{watched: Map, videos: Map, visits: Object, since: (number|null)}}
   */
  function readRemote(all, now) {
    const limit = now + DAY_MS;
    const remote = {
      watched: new Map(),
      videos: new Map(),
      visits: {},
      since: null,
    };
    for (let part = 0; part < WATCHED_PARTS; part += 1) {
      for (const [id, entry] of decodeWatched(all[`${PREFIX}w${part}`])) {
        remote.watched.set(id, entry);
      }
    }
    for (let part = 0; part < VIDEO_PARTS; part += 1) {
      const videos = all[`${PREFIX}v${part}`];
      for (const [id, value] of Object.entries(
        isPlainObject(videos) ? videos : {},
      )) {
        const entry = parseVideo(value);
        if (
          entry &&
          entry.seenAt <= limit &&
          YouTubeGroupsWatched.isValidVideoId(id)
        ) {
          remote.videos.set(id, entry);
        }
      }
    }
    const visits = all[VISITS_KEY];
    if (isPlainObject(visits)) {
      remote.since = isTime(visits.since) ? visits.since : null;
      for (const [id, ms] of Object.entries(
        isPlainObject(visits.visits) ? visits.visits : {},
      )) {
        if (isTime(ms) && ms <= limit) {
          remote.visits[id] = ms;
        }
      }
    }
    return remote;
  }

  /**
   * Cambio más reciente que hay en las partes de storage.sync: vistos y
   * desmarcados, vídeos observados y visitas a grupos. Las marcas posteriores a
   * `now` (un equipo con el reloj adelantado) no cuentan.
   * @param {Object} all Resultado de `sync.get(null)`.
   * @param {number} now Marca de tiempo en ms.
   * @returns {number|null} Ms, o null si no hay ninguna.
   */
  function getLastChange(all, now) {
    const { watched, videos, visits } = readRemote(all, now);
    let last = 0;
    const add = (ms) => {
      if (ms <= now && ms > last) {
        last = ms;
      }
    };
    for (const { at } of watched.values()) {
      add(at);
    }
    for (const { seenAt } of videos.values()) {
      add(seenAt);
    }
    Object.values(visits).forEach(add);
    return last || null;
  }

  /**
   * Bytes disponibles para cada parte: lo que dejan libre los grupos, a partes
   * iguales. Sale solo de lo que hay en storage.sync, así que todos los equipos
   * calculan lo mismo.
   * @param {Object} all Resultado de `sync.get(null)`.
   * @returns {number}
   */
  function getPartLimit(all) {
    let used = 0;
    for (const [key, value] of Object.entries(all)) {
      if (!key.startsWith(PREFIX)) {
        used += YouTubeGroupsSync.measureItem(key, value);
      }
    }
    const free = YouTubeGroupsSync.TOTAL_BUDGET_BYTES - used;
    return Math.max(
      0,
      Math.min(
        YouTubeGroupsSync.ITEM_BUDGET_BYTES,
        Math.floor(free / PART_COUNT),
      ),
    );
  }

  /**
   * Los elementos más recientes que caben en una parte.
   * @param {Array<[string, *]>} list Pares id -> valor.
   * @param {function(*, string): number} getTime Marca de tiempo del valor.
   * @param {function(string, *): number} getSize Bytes que ocupa.
   * @param {number} budget Bytes disponibles.
   * @returns {Map<string, *>}
   */
  function keepRecent(list, getTime, getSize, budget) {
    const kept = new Map();
    let used = 0;
    const sorted = [...list].sort(
      ([idA, a], [idB, b]) =>
        getTime(b, idB) - getTime(a, idA) || (idA < idB ? -1 : 1),
    );
    for (const [id, value] of sorted) {
      used += getSize(id, value);
      if (used > budget) {
        break;
      }
      kept.set(id, value);
    }
    return kept;
  }

  /**
   * Reparte los vistos en sus partes y descarta los más antiguos que no caben.
   * @param {Map} entries Vistos fusionados.
   * @param {number} limit Bytes por parte.
   * @returns {Map[]} Una entrada por parte.
   */
  function splitWatched(entries, limit) {
    const lists = Array.from({ length: WATCHED_PARTS }, () => []);
    for (const pair of entries) {
      lists[getPart(pair[0], WATCHED_PARTS)].push(pair);
    }
    const overhead = YouTubeGroupsSync.measureItem(`${PREFIX}w0`, "");
    return lists.map((list) =>
      keepRecent(
        list,
        (entry) => entry.at,
        () => WATCHED_ENTRY_LENGTH,
        limit - overhead,
      ),
    );
  }

  /** Bytes de una propiedad en el JSON de un objeto, con su coma. */
  function measureProperty(id, value) {
    return YouTubeGroupsSync.measureItem("", { [id]: value }) - 1;
  }

  /**
   * Partes de la réplica que este equipo debe escribir: las que ganan algo con
   * lo suyo y las que pasan del límite. Quitar lo que sobra no es motivo para
   * escribir, o dos equipos con grupos distintos no pararían nunca.
   * @returns {Object} Elementos para `sync.set`.
   */
  function buildItems({ all, remote, watchedParts, merged, limit }) {
    const items = {};
    const isTooBig = (key) =>
      all[key] !== undefined &&
      YouTubeGroupsSync.measureItem(key, all[key]) > limit;

    watchedParts.forEach((entries, part) => {
      const key = `${PREFIX}w${part}`;
      const adds = [...entries].some(([id, entry]) => {
        const received = remote.watched.get(id);
        return (
          !received ||
          received.at !== entry.at ||
          received.watched !== entry.watched
        );
      });
      if (adds || isTooBig(key)) {
        items[key] = encodeWatched(entries);
      }
    });

    const videoLists = Array.from({ length: VIDEO_PARTS }, () => []);
    for (const [id, entry] of merged.videos) {
      videoLists[getPart(id, VIDEO_PARTS)].push([id, entry]);
    }
    videoLists.forEach((list, part) => {
      const key = `${PREFIX}v${part}`;
      const kept = keepRecent(
        list,
        // Los que ya están van primero: si uno nuevo los echara, dos equipos con
        // la parte llena se quitarían los vídeos el uno al otro sin parar.
        (entry, id) => entry.seenAt + (remote.videos.has(id) ? MAX_TIME : 0),
        (id, entry) => measureProperty(id, serializeVideo(entry)),
        limit - YouTubeGroupsSync.measureItem(key, {}),
      );
      const adds = [...kept].some(
        ([id, entry]) =>
          JSON.stringify(serializeVideo(entry)) !==
          JSON.stringify(
            remote.videos.has(id)
              ? serializeVideo(remote.videos.get(id))
              : null,
          ),
      );
      if (adds || isTooBig(key)) {
        items[key] = Object.fromEntries(
          [...kept].map(([id, entry]) => [id, serializeVideo(entry)]),
        );
      }
    });

    const since =
      merged.state.since === null ? null : Math.floor(merged.state.since);
    const visits = keepRecent(
      Object.entries(merged.visits),
      (ms) => ms,
      measureProperty,
      limit - YouTubeGroupsSync.measureItem(VISITS_KEY, { since, visits: {} }),
    );
    const addsVisits = [...visits].some(([id, ms]) => remote.visits[id] !== ms);
    if (addsVisits || since !== remote.since || isTooBig(VISITS_KEY)) {
      items[VISITS_KEY] = { since, visits: Object.fromEntries(visits) };
    }
    return items;
  }

  /**
   * Fusiona lo local con storage.sync, en los dos sentidos. Solo escribe lo que
   * cambia. Quien llama comprueba que la sincronización está activa.
   * @param {{now?: function(): number}} [options]
   * @returns {Promise<{received: boolean, sent: string[]}>} Si ha cambiado algo
   *   local y las partes escritas.
   */
  async function run({ now = Date.now } = {}) {
    const storage = YouTubeGroupsStorage;
    const area = browser.storage.sync;
    const time = now();
    const all = await area.get(null);
    const limit = getPartLimit(all);
    const remote = readRemote(all, time);
    const base = decodeWatched(await storage.getActivityBase());

    const watched = await storage.withLock(storage.KEYS.watched, async () => {
      const result = mergeWatched(
        await storage.getWatchedVideos(),
        base,
        remote.watched,
        time,
      );
      if (result.applied.size > 0) {
        await storage.saveWatchedVideos(result.videos);
      }
      return result;
    });

    // Antes de enviar: si el envío falla, lo cambiado aquí no se olvida.
    // Lo recién recibido no se apunta hasta encontrarlo en local en la siguiente
    // vez: si una pestaña lo pisa ahora, se recibe otra vez en lugar de tomarse
    // por desmarcado en todos los equipos.
    const watchedParts = splitWatched(watched.entries, limit);
    const nextBase = new Map(
      watchedParts.flatMap((part) =>
        [...part].filter(([id]) => !watched.applied.has(id)),
      ),
    );
    if (encodeWatched(nextBase) !== encodeWatched(base)) {
      await storage.saveActivityBase(encodeWatched(nextBase));
    }

    const merged = await storage.withLock(storage.KEYS.newVideos, async () => {
      const [stored, groups] = await Promise.all([
        storage.getNewVideos(),
        storage.getGroups(),
      ]);
      const result = mergeNewVideos(stored, remote, {
        groups,
        watched: watched.videos,
        now: time,
      });
      if (result.changed) {
        await storage.saveNewVideos(result.state);
      }
      return result;
    });

    const items =
      limit > 0 ? buildItems({ all, remote, watchedParts, merged, limit }) : {};
    const sent = Object.keys(items);
    if (sent.length > 0) {
      await area.set(items);
    }
    return { received: watched.applied.size > 0 || merged.changed, sent };
  }

  /**
   * Olvida lo último sincronizado: la siguiente fusión suma los vistos de los
   * dos lados y no toma por desmarcado lo que falte aquí.
   * @returns {Promise<void>}
   */
  function reset() {
    return YouTubeGroupsStorage.saveActivityBase("");
  }

  return {
    run,
    reset,
    encodeWatched,
    decodeWatched,
    mergeWatched,
    mergeNewVideos,
    getPartLimit,
    getLastChange,
  };
})();
