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
 * @param {string} [html] - HTML dentro de <body>.
 * @returns {Promise<Object>} Resultado de loadDom.
 */
async function load(videosPerRow, url = SUBSCRIPTIONS_URL, html = "") {
  const dom = loadDom({ url, html, store: SETTINGS({ videosPerRow }) });
  await dom.flush();
  return dom;
}

const BAR = "#youtube-groups-grid-bar";
const GRID = "ytd-rich-grid-renderer";
const FEED_HTML =
  '<ytd-browse page-subtype="subscriptions"><div id="primary">' +
  '<ytd-rich-grid-renderer><div id="contents"></div></ytd-rich-grid-renderer>' +
  "</div></ytd-browse>";

/**
 * Botones de la barra, en su orden.
 * @param {Object} dom - Resultado de loadDom.
 * @returns {Element[]} Botones.
 */
function buttons(dom) {
  return [...dom.document.querySelectorAll(`${BAR} button`)];
}

/**
 * Botones con aria-pressed="true".
 * @param {Object} dom - Resultado de loadDom.
 * @returns {string[]} Textos de los botones pulsados.
 */
function pressed(dom) {
  return buttons(dom)
    .filter((b) => b.getAttribute("aria-pressed") === "true")
    .map((b) => b.textContent);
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

test("en suscripciones con 5 hay una sola barra antes de la cuadrícula", async () => {
  const dom = await load(5, SUBSCRIPTIONS_URL, FEED_HTML);
  assert.strictEqual(dom.document.querySelectorAll(BAR).length, 1);
  assert.strictEqual(
    dom.document.querySelector(BAR).nextElementSibling,
    dom.document.querySelector(GRID),
  );
  assert.deepStrictEqual(
    buttons(dom).map((b) => b.textContent),
    ["Automático", "3", "5", "8"],
  );
  assert.deepStrictEqual(pressed(dom), ["5"]);
});

test("con Automático la barra lo marca y <html> no lleva atributo", async () => {
  const dom = await load(0, SUBSCRIPTIONS_URL, FEED_HTML);
  assert.deepStrictEqual(pressed(dom), ["Automático"]);
  assert.strictEqual(attribute(dom), null);
});

test("en el inicio no hay barra", async () => {
  const dom = await load(5, "https://www.youtube.com/", FEED_HTML);
  assert.strictEqual(dom.document.querySelector(BAR), null);
});

test("pulsar 8 guarda el número, lo pone en <html> y lo marca", async () => {
  const dom = await load(5, SUBSCRIPTIONS_URL, FEED_HTML);
  buttons(dom)[3].click();
  // Una vuelta para escribir y otra para que llegue storage.onChanged.
  await dom.flush();
  await dom.flush();
  assert.strictEqual(dom.store.youtubeSettings.settings.videosPerRow, 8);
  assert.strictEqual(attribute(dom), "8");
  assert.deepStrictEqual(pressed(dom), ["8"]);
});

test("un cambio externo de youtubeSettings marca el valor nuevo", async () => {
  const dom = await load(5, SUBSCRIPTIONS_URL, FEED_HTML);
  await dom.browser.storage.local.set(SETTINGS({ videosPerRow: 3 }));
  await dom.flush();
  assert.deepStrictEqual(pressed(dom), ["3"]);
});

test("yt-navigate-start hacia el inicio quita la barra y yt-navigate-finish la repone", async () => {
  const dom = await load(5, SUBSCRIPTIONS_URL, FEED_HTML);
  dom.document.dispatchEvent(
    new dom.window.CustomEvent("yt-navigate-start", { detail: { url: "/" } }),
  );
  assert.strictEqual(dom.document.querySelector(BAR), null);

  dom.document.dispatchEvent(new dom.window.Event("yt-navigate-finish"));
  await dom.flush();
  assert.strictEqual(dom.document.querySelectorAll(BAR).length, 1);
});

test("con cuadrícula tardía la barra aparece al añadirla", async () => {
  const dom = await load(
    5,
    SUBSCRIPTIONS_URL,
    '<ytd-browse page-subtype="subscriptions"></ytd-browse>',
  );
  assert.strictEqual(dom.document.querySelector(BAR), null);

  const grid = dom.document.createElement("ytd-rich-grid-renderer");
  dom.document.querySelector("ytd-browse").append(grid);
  await dom.flush();
  assert.strictEqual(dom.document.querySelector(BAR).nextElementSibling, grid);
});

test("si YouTube repinta la cuadrícula, la barra se recoloca una sola vez", async () => {
  const dom = await load(5, SUBSCRIPTIONS_URL, FEED_HTML);
  dom.document.querySelector(BAR).remove();
  await dom.flush();
  assert.strictEqual(dom.document.querySelectorAll(BAR).length, 1);

  const old = dom.document.querySelector(GRID);
  const fresh = dom.document.createElement("ytd-rich-grid-renderer");
  old.replaceWith(fresh);
  await dom.flush();
  assert.strictEqual(dom.document.querySelectorAll(BAR).length, 1);
  assert.strictEqual(dom.document.querySelector(BAR).nextElementSibling, fresh);
});

test("una cuadrícula en un ytd-browse oculto no lleva barra", async () => {
  const dom = await load(
    5,
    SUBSCRIPTIONS_URL,
    FEED_HTML.replace("<ytd-browse ", "<ytd-browse hidden "),
  );
  assert.strictEqual(dom.document.querySelector(BAR), null);
});

const SECTION_HTML =
  '<ytd-rich-section-renderer><div id="content"><ytd-shelf-renderer>' +
  '<div id="dismissible"><div class="grid-subheader"><div id="title-container">' +
  '<h2><yt-icon id="icon"></yt-icon><div id="title-text"><span id="title">Más recientes</span></div>' +
  '<div id="sort-filter"></div></h2></div></div></div></ytd-shelf-renderer></div>' +
  "</ytd-rich-section-renderer>";
const HEADER_FEED_HTML = FEED_HTML.replace(
  '<div id="contents"></div>',
  `<div id="contents">${SECTION_HTML}</div>`,
);

/**
 * Crea una sección nueva con cabecera, como la repinta YouTube.
 * @param {Object} dom - Resultado de loadDom.
 * @returns {Element} Sección.
 */
function newSection(dom) {
  const holder = dom.document.createElement("div");
  holder.innerHTML = SECTION_HTML;
  return holder.firstElementChild;
}

test("con cabecera, la barra queda justo después de #title-text en el h2", async () => {
  const dom = await load(5, SUBSCRIPTIONS_URL, HEADER_FEED_HTML);
  const bar = dom.document.querySelector(BAR);
  assert.strictEqual(dom.document.querySelectorAll(BAR).length, 1);
  assert.strictEqual(bar.previousElementSibling.id, "title-text");
  assert.strictEqual(bar.parentElement.localName, "h2");
});

test("si la cabecera aparece después, la barra pasa del respaldo al título", async () => {
  const dom = await load(5, SUBSCRIPTIONS_URL, FEED_HTML);
  const grid = dom.document.querySelector(GRID);
  assert.strictEqual(dom.document.querySelector(BAR).nextElementSibling, grid);

  grid.querySelector("#contents").append(newSection(dom));
  await dom.flush();
  assert.strictEqual(dom.document.querySelectorAll(BAR).length, 1);
  assert.strictEqual(
    dom.document.querySelector(BAR).previousElementSibling.id,
    "title-text",
  );
});

test("si YouTube repinta la sección, la barra vuelve al título nuevo", async () => {
  const dom = await load(5, SUBSCRIPTIONS_URL, HEADER_FEED_HTML);
  const fresh = newSection(dom);
  dom.document.querySelector("ytd-rich-section-renderer").replaceWith(fresh);
  await dom.flush();
  const bars = dom.document.querySelectorAll(BAR);
  assert.strictEqual(bars.length, 1);
  assert.ok(fresh.contains(bars[0]));
  assert.strictEqual(bars[0].previousElementSibling.id, "title-text");
});

test("fuera de suscripciones la barra del título se quita", async () => {
  const dom = await load(5, SUBSCRIPTIONS_URL, HEADER_FEED_HTML);
  dom.document.dispatchEvent(
    new dom.window.CustomEvent("yt-navigate-start", { detail: { url: "/" } }),
  );
  assert.strictEqual(dom.document.querySelector(BAR), null);
});

test("si guardar falla, la barra vuelve a 5, se habilita y avisa", async () => {
  const dom = await load(5, SUBSCRIPTIONS_URL, FEED_HTML);
  const originalSet = dom.browser.storage.local.set;
  dom.browser.storage.local.set = async () => {
    throw new Error("sin espacio");
  };
  const errors = [];
  const originalError = dom.window.console.error;
  dom.window.console.error = (...args) => errors.push(args);
  try {
    buttons(dom)[1].click();
    await dom.flush();
  } finally {
    dom.window.console.error = originalError;
    dom.browser.storage.local.set = originalSet;
  }
  assert.deepStrictEqual(pressed(dom), ["5"]);
  assert.ok(buttons(dom).every((b) => !b.disabled));
  assert.match(
    dom.document.querySelector("#youtube-groups-toast").textContent,
    /No se pudo guardar el ajuste/,
  );
});
