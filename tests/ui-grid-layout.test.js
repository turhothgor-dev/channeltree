// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Javier López Diego

"use strict";

const test = require("node:test");
const assert = require("node:assert");
const { loadDom } = require("./helpers/load-dom");

const ATTRIBUTE = "data-youtube-groups-videos-per-row";
const SUBSCRIPTIONS_URL = "https://www.youtube.com/feed/subscriptions";

const SETTINGS = (settings) => ({
  youtubeSettings: { version: 1, settings },
});

/**
 * Carga una página con `videosPerRow` guardado y espera a que se estabilice.
 * @param {number} videosPerRow - Valor guardado.
 * @param {string} [url] - URL de la página.
 * @returns {Promise<Object>} Resultado de loadDom.
 */
async function load(videosPerRow, url = SUBSCRIPTIONS_URL) {
  const dom = loadDom({ url, store: SETTINGS({ videosPerRow }) });
  await dom.flush();
  return dom;
}

/**
 * Valor del atributo en <html>.
 * @param {Object} dom - Resultado de loadDom.
 * @returns {string|null} Valor, o null si no está.
 */
function attribute(dom) {
  return dom.document.documentElement.getAttribute(ATTRIBUTE);
}

test("en suscripciones con 5 guardado, <html> lleva el atributo 5", async () => {
  const dom = await load(5);
  assert.strictEqual(attribute(dom), "5");
});

test("en el inicio no hay atributo aunque haya un valor guardado", async () => {
  const dom = await load(5, "https://www.youtube.com/");
  assert.strictEqual(attribute(dom), null);
});

test("con Automático (0) no hay atributo", async () => {
  const dom = await load(0);
  assert.strictEqual(attribute(dom), null);
});

test("un cambio de youtubeSettings se aplica sin recargar", async () => {
  const dom = await load(5);
  await dom.browser.storage.local.set(SETTINGS({ videosPerRow: 8 }));
  await dom.flush();
  assert.strictEqual(attribute(dom), "8");

  await dom.browser.storage.local.set(SETTINGS({ videosPerRow: 0 }));
  await dom.flush();
  assert.strictEqual(attribute(dom), null);
});

test("yt-navigate-start hacia el inicio lo quita y yt-navigate-finish lo vuelve a poner", async () => {
  const dom = await load(5);
  dom.document.dispatchEvent(
    new dom.window.CustomEvent("yt-navigate-start", {
      detail: { url: "/" },
    }),
  );
  assert.strictEqual(attribute(dom), null);

  dom.document.dispatchEvent(new dom.window.Event("yt-navigate-finish"));
  assert.strictEqual(attribute(dom), "5");
});
