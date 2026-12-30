// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Javier López Diego

"use strict";

const test = require("node:test");
const assert = require("node:assert");
const { loadModules, plain } = require("./helpers/load-modules");
const { createSyncArea } = require("./helpers/sync-area");

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const NOW = Date.UTC(2026, 11, 29, 12);
const CHANNEL_A = "https://www.youtube.com/@canala";
const CHANNEL_B = "https://www.youtube.com/@canalb";

/** Id de vídeo válido (11 caracteres) a partir de un número o una letra. */
const videoId = (value) => String(value).padStart(11, "x");

function makeGroups() {
  const group = (id, channels, subgroups = []) => ({
    id,
    name: id,
    type: "group",
    channels: channels.map((url) => ({ name: url, url })),
    subgroups,
    icon: "",
    color: "",
  });
  return [
    group("padre", [CHANNEL_A], [group("hijo", [CHANNEL_B])]),
    group("otro", [CHANNEL_B]),
  ];
}

function video(channel, seenAt, publishedBefore = seenAt - HOUR) {
  return { channel, seenAt, publishedBefore };
}

/** Un equipo con la sincronización activa sobre el `storage.sync` común. */
function makeDevice(mock, { watched = {}, newVideos, groups, ...rest } = {}) {
  const env = loadModules(
    {
      youtubeGroups: { version: 1, groups: groups ?? makeGroups() },
      youtubeWatched: { version: 1, videos: watched },
      ...(newVideos
        ? { youtubeNewVideos: { version: 1, visits: {}, ...newVideos } }
        : {}),
      youtubeSync: { version: 1, enabled: true, deviceId: "x", ...rest },
    },
    { sync: mock.area },
  );
  const { YouTubeGroupsNewVideos, YouTubeGroupsStorage: storage } = env;
  return {
    ...env,
    run: (now = NOW) => env.YouTubeGroupsActivitySync.run({ now: () => now }),
    watchedIds: () => Object.keys(env.store.youtubeWatched.videos).sort(),
    async mark(id, at) {
      const videos = await storage.getWatchedVideos();
      await storage.saveWatchedVideos({ ...videos, [id]: { watchedAt: at } });
    },
    async unmark(id) {
      const videos = await storage.getWatchedVideos();
      delete videos[id];
      await storage.saveWatchedVideos(videos);
    },
    async counts() {
      return plain([
        ...YouTubeGroupsNewVideos.countNewVideos(
          await storage.getNewVideos(),
          await storage.getGroups(),
          await storage.getWatchedVideos(),
        ),
      ]);
    },
  };
}

/** Fusiona por turnos hasta que nadie escribe; falla si no se para. */
async function settle(devices, now = NOW) {
  for (let round = 0; round < 6; round += 1) {
    let writes = 0;
    for (const device of devices) {
      const { sent, received } = await device.run(now);
      writes += sent.length + (received ? 1 : 0);
    }
    if (writes === 0) {
      return;
    }
  }
  assert.fail("los equipos no dejan de escribir");
}

test("los vistos de los dos equipos se suman", async () => {
  const mock = createSyncArea();
  const a = makeDevice(mock, { watched: { [videoId(1)]: { watchedAt: 10 } } });
  const b = makeDevice(mock, { watched: { [videoId(2)]: { watchedAt: 20 } } });

  await settle([a, b]);

  assert.deepStrictEqual(a.watchedIds(), [videoId(1), videoId(2)]);
  assert.deepStrictEqual(b.watchedIds(), [videoId(1), videoId(2)]);
  assert.strictEqual(
    b.store.youtubeWatched.videos[videoId(1)].watchedAt,
    10,
    "conserva la fecha en que se vio",
  );
});

test("desmarcar en un equipo llega al otro, y volver a marcar también", async () => {
  const mock = createSyncArea();
  const a = makeDevice(mock, { watched: { [videoId(1)]: { watchedAt: 10 } } });
  const b = makeDevice(mock);
  await settle([a, b]);

  await b.unmark(videoId(1));
  await settle([a, b], NOW + 1000);
  assert.deepStrictEqual(a.watchedIds(), []);
  assert.deepStrictEqual(b.watchedIds(), []);

  await a.mark(videoId(1), NOW + 2000);
  await settle([a, b], NOW + 3000);
  assert.deepStrictEqual(b.watchedIds(), [videoId(1)]);
});

test("cambios en los dos equipos antes de sincronizar: no se pierde ninguno", async () => {
  const mock = createSyncArea();
  const a = makeDevice(mock, { watched: { [videoId(1)]: { watchedAt: 10 } } });
  const b = makeDevice(mock);
  await settle([a, b]);

  await a.mark(videoId(2), NOW + 100);
  await b.mark(videoId(3), NOW + 200);
  await b.unmark(videoId(1));
  await settle([a, b], NOW + 1000);

  assert.deepStrictEqual(a.watchedIds(), [videoId(2), videoId(3)]);
  assert.deepStrictEqual(b.watchedIds(), [videoId(2), videoId(3)]);
});

test("un envío que falla no olvida un vídeo desmarcado", async () => {
  const mock = createSyncArea();
  const a = makeDevice(mock, { watched: { [videoId(1)]: { watchedAt: 10 } } });
  const b = makeDevice(mock);
  await settle([a, b]);

  await a.unmark(videoId(1));
  mock.failNextSet("sin red");
  await assert.rejects(a.run(NOW + 1000), /sin red/);
  await settle([a, b], NOW + 2000);

  assert.deepStrictEqual(a.watchedIds(), []);
  assert.deepStrictEqual(b.watchedIds(), []);
});

test("si no caben todos los vistos viajan los más recientes y no se borra ninguno", async () => {
  const mock = createSyncArea();
  const watched = {};
  for (let i = 0; i < 4000; i += 1) {
    watched[videoId(i)] = { watchedAt: 1000 + i };
  }
  const a = makeDevice(mock, { watched });
  const b = makeDevice(mock);
  await settle([a, b]);

  assert.strictEqual(a.watchedIds().length, 4000);
  const received = b.watchedIds();
  assert.ok(received.length > 1500 && received.length < 1700);
  assert.ok(received.includes(videoId(3999)));
  assert.ok(!received.includes(videoId(0)));
});

test("los dos equipos cuentan los mismos vídeos nuevos por grupo", async () => {
  const mock = createSyncArea();
  const a = makeDevice(mock, {
    newVideos: {
      since: NOW - 10 * DAY,
      visits: { otro: NOW - 5 * HOUR },
      videos: {
        [videoId("a")]: video(CHANNEL_A, NOW - 3 * HOUR),
        [videoId("b")]: video(CHANNEL_B, NOW - 2 * HOUR),
        [videoId("c")]: video(CHANNEL_B, NOW - 9 * HOUR),
      },
    },
  });
  const b = makeDevice(mock, {
    newVideos: {
      since: NOW - DAY,
      videos: { [videoId("d")]: video(CHANNEL_A, NOW - HOUR) },
    },
  });
  await settle([a, b]);

  const counts = await a.counts();
  assert.deepStrictEqual(counts, [
    ["padre", 4],
    ["hijo", 2],
    ["otro", 1],
  ]);
  assert.deepStrictEqual(await b.counts(), counts);
});

test("con las partes de vídeos llenas y horas distintas, dejan de escribir", async () => {
  const mock = createSyncArea();
  const makeVideos = (offset) =>
    Object.fromEntries(
      Array.from({ length: 800 }, (_, i) => [
        videoId(i),
        video(CHANNEL_A, NOW - DAY + ((i * 7919 * offset) % 5000)),
      ]),
    );
  const devices = [1, 3, 11].map((offset) =>
    makeDevice(mock, {
      newVideos: { since: NOW - 10 * DAY, videos: makeVideos(offset) },
    }),
  );

  await settle(devices);

  assert.deepStrictEqual(await devices[0].counts(), [["padre", 800]]);
  assert.deepStrictEqual(await devices[1].counts(), [["padre", 800]]);
});

test("si una pestaña pisa los vistos recién recibidos, se reciben otra vez", async () => {
  const mock = createSyncArea();
  const watched = Object.fromEntries(
    Array.from({ length: 200 }, (_, i) => [videoId(i), { watchedAt: i }]),
  );
  const a = makeDevice(mock, { watched });
  const b = makeDevice(mock);
  await a.run();
  // La pestaña de B leyó antes de recibir y guarda después.
  await b.run();
  await b.YouTubeGroupsStorage.saveWatchedVideos({
    [videoId("nuevo")]: { watchedAt: NOW },
  });
  await settle([b, a], NOW + 1000);

  assert.strictEqual(a.watchedIds().length, 201);
  assert.strictEqual(b.watchedIds().length, 201);
});

test("activar no quita un visto que otro equipo desmarcó después", async () => {
  const mock = createSyncArea();
  const watched = { [videoId(1)]: { watchedAt: 10 } };
  const a = makeDevice(mock, { watched });
  await settle([a]);
  await a.unmark(videoId(1));
  await settle([a], NOW + 1000);

  const b = makeDevice(mock, { watched });
  await settle([b, a], NOW + 2000);

  assert.deepStrictEqual(b.watchedIds(), [videoId(1)]);
  assert.deepStrictEqual(a.watchedIds(), [videoId(1)]);
});

test("una visita con el reloj adelantado no se envía en cada fusión", async () => {
  const mock = createSyncArea();
  const a = makeDevice(mock, {
    newVideos: { since: NOW, visits: { otro: NOW + 5 * DAY }, videos: {} },
  });
  await a.run();
  for (let i = 1; i < 5; i += 1) {
    assert.deepStrictEqual(plain((await a.run(NOW + i)).sent), []);
  }
});

test("ver un grupo o un vídeo en un equipo baja el número en el otro", async () => {
  const mock = createSyncArea();
  const newVideos = {
    since: NOW - 10 * DAY,
    videos: {
      [videoId("a")]: video(CHANNEL_A, NOW - 3 * HOUR),
      [videoId("b")]: video(CHANNEL_B, NOW - 2 * HOUR),
    },
  };
  const a = makeDevice(mock, { newVideos });
  const b = makeDevice(mock);
  await settle([a, b]);
  assert.deepStrictEqual(await b.counts(), [
    ["padre", 2],
    ["hijo", 1],
    ["otro", 1],
  ]);

  const { YouTubeGroupsNewVideos: N, YouTubeGroupsStorage: S } = b;
  await S.saveNewVideos(
    N.acknowledgeGroups(await S.getNewVideos(), ["otro"], NOW + 100),
  );
  await b.mark(videoId("a"), NOW + 100);
  await settle([a, b], NOW + 1000);

  assert.deepStrictEqual(await a.counts(), [
    ["padre", 1],
    ["hijo", 1],
  ]);
  assert.deepStrictEqual(await b.counts(), await a.counts());
});

test("el mismo vídeo observado más tarde en otro equipo no vuelve a contar", async () => {
  const mock = createSyncArea();
  const visits = { padre: NOW - 5 * HOUR };
  const a = makeDevice(mock, {
    newVideos: {
      since: 0,
      visits,
      videos: { [videoId("a")]: video(CHANNEL_A, NOW - 6 * HOUR) },
    },
  });
  // YouTube redondea la edad: aquí parece publicado después de la visita.
  const b = makeDevice(mock, {
    newVideos: {
      since: 0,
      videos: {
        [videoId("a")]: video(CHANNEL_A, NOW - HOUR, NOW - 4 * HOUR),
      },
    },
  });
  await settle([b, a]);

  assert.deepStrictEqual(await a.counts(), []);
  assert.deepStrictEqual(await b.counts(), []);
});

test("con grupos distintos en cada equipo, dejan de escribir", async () => {
  const mock = createSyncArea();
  const newVideos = {
    since: NOW - 10 * DAY,
    visits: { otro: NOW - HOUR },
    videos: { [videoId("b")]: video(CHANNEL_B, NOW - 2 * HOUR) },
  };
  const a = makeDevice(mock, { newVideos });
  const b = makeDevice(mock, { newVideos, groups: [makeGroups()[1]] });
  const c = makeDevice(mock, { groups: [] });

  await settle([a, b, c]);

  assert.deepStrictEqual(await a.counts(), [
    ["padre", 1],
    ["hijo", 1],
  ]);
  assert.deepStrictEqual(await b.counts(), []);
});

test("un reloj adelantado no provoca escrituras sin fin", async () => {
  const mock = createSyncArea();
  const future = NOW + 400 * DAY;
  const a = makeDevice(mock, {
    watched: { [videoId(1)]: { watchedAt: future } },
    newVideos: {
      since: NOW - DAY,
      visits: { otro: future },
      videos: { [videoId("a")]: video(CHANNEL_A, future) },
    },
  });
  await settle([a, makeDevice(mock)]);
});

test("ignora los datos dañados de storage.sync y los corrige", async () => {
  const mock = createSyncArea();
  mock.inject({
    "ygActivity:w0": "esto no vale",
    "ygActivity:w1": 7,
    "ygActivity:v0": { corto: [], [videoId("z")]: ["/@canala", "x", null] },
    "ygActivity:v1": [],
    "ygActivity:a": { since: "ayer", visits: { otro: "hoy" } },
  });
  const a = makeDevice(mock, { watched: { [videoId(1)]: { watchedAt: 10 } } });
  const b = makeDevice(mock);
  await settle([a, b]);

  assert.deepStrictEqual(a.watchedIds(), [videoId(1)]);
  assert.deepStrictEqual(b.watchedIds(), [videoId(1)]);
});

test("los límites: las partes caben junto a unos grupos grandes", async () => {
  const mock = createSyncArea();
  const chunk = "g".repeat(7900);
  for (let i = 0; i < 9; i += 1) {
    mock.inject({ [`ygSync:${i}`]: chunk });
  }
  const watched = {};
  for (let i = 0; i < 4000; i += 1) {
    watched[videoId(i)] = { watchedAt: 1000 + i };
  }
  const a = makeDevice(mock, { watched });
  await settle([a]);

  const S = a.YouTubeGroupsSync;
  const total = Object.entries(mock.data).reduce(
    (sum, [key, value]) => sum + S.measureItem(key, value),
    0,
  );
  assert.ok(total <= S.TOTAL_BUDGET_BYTES);
  assert.ok(mock.data["ygActivity:w0"].length > 0);
});

/** Replicador real con temporizadores manuales, como en el fondo. */
function makeReplicator(device) {
  const timers = new Map();
  let next = 1;
  let clock = NOW;
  const replicator = device.YouTubeGroupsSync.createReplicator({
    setTimer: (fn) => {
      timers.set(next, fn);
      next += 1;
      return next - 1;
    },
    clearTimer: (id) => timers.delete(id),
    now: () => clock,
    activity: device.YouTubeGroupsActivitySync,
  });
  return {
    ...replicator,
    timers,
    setClock: (value) => {
      clock = value;
    },
    async fire() {
      const pending = [...timers.values()];
      timers.clear();
      pending.forEach((fn) => fn());
      await new Promise((resolve) => setTimeout(resolve, 20));
    },
  };
}

const activityKeys = (mock) =>
  Object.keys(mock.data).filter((key) => key.startsWith("ygActivity:"));

test("el replicador envía tras un cambio local y recibe sin avisar", async () => {
  const mock = createSyncArea();
  const a = makeDevice(mock, { watched: { [videoId(1)]: { watchedAt: 10 } } });
  const b = makeDevice(mock);
  const ra = makeReplicator(a);
  const rb = makeReplicator(b);

  await ra.onStorageChanged({ youtubeWatched: {} }, "local");
  assert.deepStrictEqual(activityKeys(mock), [], "espera antes de enviar");
  await ra.fire();
  assert.ok(activityKeys(mock).length > 0);

  await rb.onStorageChanged({ "ygActivity:w0": {} }, "sync");
  assert.deepStrictEqual(b.watchedIds(), [videoId(1)]);
  assert.strictEqual(b.store.youtubeSync.lastReceivedAt ?? null, null);
});

test("con la sincronización desactivada no se lee ni se escribe", async () => {
  const mock = createSyncArea();
  const a = makeDevice(mock, {
    watched: { [videoId(1)]: { watchedAt: 10 } },
    enabled: false,
  });
  const replicator = makeReplicator(a);
  await replicator.reconcile();
  await replicator.onStorageChanged({ youtubeWatched: {} }, "local");
  await replicator.fire();

  assert.deepStrictEqual(mock.calls, { get: 0, set: 0, remove: 0 });
});

test("reactivar suma los vistos: lo que falta aquí no se toma por desmarcado", async () => {
  const mock = createSyncArea();
  const a = makeDevice(mock, { watched: { [videoId(1)]: { watchedAt: 10 } } });
  const b = makeDevice(mock);
  await settle([a, b]);
  const replicator = makeReplicator(b);
  const send = (action) =>
    replicator.handleMessage({ type: "youtube-groups:sync", action });

  await send("disable");
  await b.unmark(videoId(1));
  const response = await send("enable");

  assert.strictEqual(response.result, "enabled");
  assert.deepStrictEqual(b.watchedIds(), [videoId(1)]);
  await a.run();
  assert.deepStrictEqual(a.watchedIds(), [videoId(1)]);
});

test("los grupos tienen prioridad: las partes se quitan y se rehacen más pequeñas", async () => {
  const mock = createSyncArea();
  const watched = {};
  for (let i = 0; i < 4000; i += 1) {
    watched[videoId(i)] = { watchedAt: 1000 + i };
  }
  const channels = Array.from(
    { length: 900 },
    (_, i) => `https://www.youtube.com/@canal${i}`,
  );
  const groups = makeGroups();
  const a = makeDevice(mock, { watched });
  await a.run();
  const before = mock.data["ygActivity:w0"].length;

  groups[0].channels = channels.map((url) => ({ name: url, url }));
  await a.YouTubeGroupsStorage.saveGroups(groups);
  const outcome = await a.YouTubeGroupsSync.push({ now: () => NOW });
  assert.strictEqual(outcome.result, "sent");
  assert.strictEqual(a.store.youtubeSync.enabled, true);

  await settle([a]);
  const after = mock.data["ygActivity:w0"].length;
  assert.ok(after > 0 && after < before, `${before} -> ${after}`);
  assert.strictEqual(a.watchedIds().length, 4000);
});

test("getLastChange da la marca más reciente de cada tipo de dato", () => {
  const { YouTubeGroupsActivitySync: A } = loadModules();
  const at = (ms) => ms.toString(36).padStart(8, "0");
  const watched = (flag, ms) => `${flag}${videoId(1)}${at(ms)}`;
  const entry = (seenAt) => ["/@canala", seenAt, seenAt - HOUR];
  const all = {
    "ygActivity:w0": watched("1", NOW - 3000),
    "ygActivity:v0": { [videoId(2)]: entry(NOW - 2000) },
    "ygActivity:a": { since: NOW, visits: { padre: NOW - 1000 } },
  };

  assert.strictEqual(A.getLastChange(all, NOW), NOW - 1000);
  delete all["ygActivity:a"];
  assert.strictEqual(A.getLastChange(all, NOW), NOW - 2000);
  delete all["ygActivity:v0"];
  assert.strictEqual(A.getLastChange(all, NOW), NOW - 3000);
  all["ygActivity:w0"] = watched("0", NOW - 500);
  assert.strictEqual(A.getLastChange(all, NOW), NOW - 500);
});

test("getLastChange ignora las marcas futuras y las partes no válidas", () => {
  const { YouTubeGroupsActivitySync: A } = loadModules();
  const at = (ms) => ms.toString(36).padStart(8, "0");

  assert.strictEqual(A.getLastChange({}, NOW), null);
  assert.strictEqual(
    A.getLastChange(
      {
        "ygActivity:w0": `1${videoId(1)}${at(NOW + 1)}`,
        "ygActivity:w1": "basura",
        "ygActivity:w2": `1${videoId(2)}${at(0)}`,
        "ygActivity:v0": { [videoId(3)]: ["/@canala", NOW + 1, NOW] },
        "ygActivity:v1": { [videoId(4)]: ["/@canala", "ayer", NOW] },
        "ygActivity:v2": 7,
        "ygActivity:a": { since: NOW, visits: { padre: NOW + 1, otro: "x" } },
      },
      NOW,
    ),
    null,
  );
});

test("marcar y desmarcar un visto adelanta lastChangeAt sin tocar lastReceivedAt", async () => {
  const mock = createSyncArea();
  const a = makeDevice(mock);
  const replicator = makeReplicator(a);
  replicator.setClock(NOW - DAY);
  await replicator.reconcile();
  assert.strictEqual(a.store.youtubeSync.lastChangeAt, NOW - DAY);
  replicator.setClock(NOW);

  await a.mark(videoId(1), NOW - 1000);
  await replicator.onStorageChanged({ youtubeWatched: {} }, "local");
  await replicator.fire();
  assert.strictEqual(a.store.youtubeSync.lastChangeAt, NOW - 1000);

  replicator.setClock(NOW + 5000);
  await a.unmark(videoId(1));
  await replicator.onStorageChanged({ youtubeWatched: {} }, "local");
  await replicator.fire();
  assert.strictEqual(a.store.youtubeSync.lastChangeAt, NOW + 5000);
  assert.strictEqual(a.store.youtubeSync.lastReceivedAt ?? null, null);
});

test("dos equipos sincronizados acaban con la misma fecha y sin cambios no escriben", async () => {
  const mock = createSyncArea();
  const a = makeDevice(mock, { watched: { [videoId(1)]: { watchedAt: 10 } } });
  const b = makeDevice(mock, {
    watched: { [videoId(2)]: { watchedAt: NOW - 1000 } },
    deviceId: "y",
  });
  const ra = makeReplicator(a);
  const rb = makeReplicator(b);
  for (const replicator of [ra, rb, ra]) {
    await replicator.reconcile();
  }

  assert.strictEqual(
    a.store.youtubeSync.lastChangeAt,
    b.store.youtubeSync.lastChangeAt,
  );
  assert.ok(a.store.youtubeSync.lastChangeAt >= NOW - 1000);

  const state = a.store.youtubeSync;
  const sets = mock.calls.set;
  await ra.reconcile();
  assert.strictEqual(a.store.youtubeSync, state, "no reescribe el estado");
  assert.strictEqual(mock.calls.set, sets);
});

test("la elección al activar devuelve la fecha de un visto posterior a los grupos", async () => {
  const mock = createSyncArea();
  const a = makeDevice(mock);
  await a.YouTubeGroupsSync.push({ force: true, now: () => NOW - DAY });
  await a.mark(videoId(1), NOW - 1000);
  await a.run();
  const b = makeDevice(mock, {
    groups: [],
    enabled: false,
    deviceId: "y",
  });

  const response = await makeReplicator(b).handleMessage({
    type: "youtube-groups:sync",
    action: "enable",
  });

  assert.deepStrictEqual(plain(response), {
    result: "choose",
    remoteUpdatedAt: NOW - 1000,
  });
});

test("un estado sin lastChangeAt se lee con null y se rellena al conciliar", async () => {
  const mock = createSyncArea();
  const a = makeDevice(mock);
  assert.strictEqual(
    (await a.YouTubeGroupsStorage.getSyncState()).lastChangeAt,
    null,
  );

  await makeReplicator(a).reconcile();

  assert.strictEqual(a.store.youtubeSync.lastChangeAt, NOW);
});

test("un fallo al calcular la fecha no afecta a la sincronización", async () => {
  const mock = createSyncArea();
  const a = makeDevice(mock, {
    watched: { [videoId(1)]: { watchedAt: 10 } },
  });
  let attempts = 0;
  a.YouTubeGroupsActivitySync.getLastChange = () => {
    attempts += 1;
    throw new Error("sin fecha");
  };

  await makeReplicator(a).reconcile();

  assert.strictEqual(attempts, 1);
  assert.strictEqual(a.store.youtubeSync.lastChangeAt ?? null, null);
  assert.strictEqual(a.store.youtubeSync.status, "ok");
  assert.ok(mock.data["ygSync:meta"]);
  assert.ok(
    Object.keys(mock.data).some((key) => key.startsWith("ygActivity:")),
  );
});

test("un fallo de los vistos no cambia el estado de la sincronización", async () => {
  const mock = createSyncArea();
  const a = makeDevice(mock, {
    watched: { [videoId(1)]: { watchedAt: 10 } },
    status: "ok",
  });
  const replicator = makeReplicator(a);
  const original = console.error;
  await replicator.reconcile();
  await a.mark(videoId(2), NOW);
  mock.failNextSet("QuotaExceededError");
  console.error = () => {};
  try {
    await replicator.onStorageChanged({ "ygActivity:w0": {} }, "sync");
  } finally {
    console.error = original;
  }

  assert.strictEqual(a.store.youtubeSync.enabled, true);
  assert.strictEqual(a.store.youtubeSync.status, "ok");
});
