// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Javier López Diego

"use strict";

const test = require("node:test");
const assert = require("node:assert");
const { loadDom } = require("./helpers/load-dom");
const {
  CHANNEL_URL,
  makeGroup,
  groupsStore,
  GUIDE_HTML,
  SUBSCRIPTION_CARD_HTML,
} = require("./helpers/youtube-fixtures");

const NOTICE = ".youtube-groups__empty-group";
const ATTRIBUTE = "data-youtube-groups-empty-group";
const GRID_HTML = `<ytd-rich-grid-renderer>${SUBSCRIPTION_CARD_HTML}
  <ytd-continuation-item-renderer></ytd-continuation-item-renderer>
</ytd-rich-grid-renderer>`;
const PAGE_HTML = `${GUIDE_HTML}<ytd-browse page-subtype="subscriptions">${GRID_HTML}</ytd-browse>`;

const channel = { name: "Canal", url: CHANNEL_URL };

/**
 * Carga suscripciones con los grupos V (vacío), P (vacío, con un subgrupo con
 * canal) y C (con canal).
 * @returns {Promise<Object>} El resultado de loadDom, ya estabilizado.
 */
async function load() {
  const dom = loadDom({
    url: "https://www.youtube.com/feed/subscriptions",
    html: PAGE_HTML,
    store: groupsStore([
      makeGroup("V"),
      makeGroup("P", {
        subgroups: [makeGroup("P1", { channels: [channel] })],
      }),
      makeGroup("C", { channels: [channel] }),
    ]),
  });
  await dom.flush();
  return dom;
}

async function select(dom, id) {
  dom.document
    .querySelector(`#youtube-groups-guide [data-group-id="${id}"]`)
    .click();
  await dom.flush();
}

function assertNotice(dom, expected, message) {
  const { document } = dom;
  assert.strictEqual(
    document.querySelectorAll(NOTICE).length,
    expected ? 1 : 0,
    message,
  );
  assert.strictEqual(
    document.documentElement.hasAttribute(ATTRIBUTE),
    expected,
    message,
  );
}

test("un grupo sin canales muestra el aviso tras la cuadrícula y para la carga", async () => {
  const dom = await load();
  assertNotice(dom, false, "sin filtro");
  await select(dom, "V");
  assertNotice(dom, true);
  const notice = dom.document.querySelector(NOTICE);
  assert.strictEqual(
    notice.previousElementSibling.localName,
    "ytd-rich-grid-renderer",
  );
  assert.match(notice.textContent, /Este grupo no tiene canales/);

  notice.querySelector("button").click();
  assert.ok(dom.messages.some((m) => m.type === "youtube-groups:open-editor"));

  await select(dom, "V");
  assertNotice(dom, false, "al quitar el filtro");
});

test("no hay aviso con canales, propios o de un subgrupo, ni con Sin grupo", async () => {
  const dom = await load();
  await select(dom, "V");
  for (const id of ["C", "P"]) {
    await select(dom, id);
    assertNotice(dom, false, id);
  }
  dom.document.querySelector(".youtube-groups__guide-item--ungrouped").click();
  await dom.flush();
  assertNotice(dom, false, "Sin grupo");
});

test("el aviso se quita al añadir un canal al grupo", async () => {
  const dom = await load();
  await select(dom, "V");
  await dom.browser.storage.local.set(
    groupsStore([makeGroup("V", { channels: [channel] })]),
  );
  await dom.flush();
  assertNotice(dom, false);
});

test("el aviso sigue al ajuste de vídeos fuera del filtro", async () => {
  const dom = await load();
  await select(dom, "V");
  for (const [outsideMode, expected] of [
    ["dim", false],
    ["hide", true],
  ]) {
    await dom.browser.storage.local.set({
      youtubeSettings: { version: 1, settings: { outsideMode } },
    });
    await dom.flush();
    assertNotice(dom, expected, outsideMode);
  }
});

test("el aviso se repone si YouTube rehace la cuadrícula y se quita al salir de suscripciones", async () => {
  const dom = await load();
  await select(dom, "V");
  const browse = dom.document.querySelector("ytd-browse");
  browse.innerHTML = "<ytd-section-list-renderer></ytd-section-list-renderer>";
  await dom.flush();
  assertNotice(dom, false, "sin cuadrícula no se para la carga");
  browse.innerHTML = GRID_HTML;
  await dom.flush();
  assertNotice(dom, true);

  dom.window.history.pushState({}, "", "/");
  dom.document.dispatchEvent(new dom.window.Event("yt-navigate-finish"));
  await dom.flush();
  assertNotice(dom, false);
});
