// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Javier López Diego

"use strict";

const test = require("node:test");
const assert = require("node:assert");
const { loadDom } = require("./helpers/load-dom");
const {
  makeGroup,
  groupsStore,
  GUIDE_HTML,
  MINI_GUIDE_HTML,
  SUBSCRIPTION_CARD_HTML,
} = require("./helpers/youtube-fixtures");

const GUIDE = "#youtube-groups-guide";
const MINI = "#youtube-groups-mini-guide";
const MENU = "#youtube-groups-menu";
const CONTROL = ".youtube-groups__subscription-control";
const URL = "https://www.youtube.com/feed/subscriptions";

/**
 * Carga una página.
 * @param {string} html - Contenido de `<body>`.
 * @returns {Promise<Object>} El resultado de loadDom, ya estabilizado.
 */
async function load(html) {
  const dom = loadDom({
    url: URL,
    html,
    store: groupsStore([makeGroup("A", { subgroups: [makeGroup("A1")] })]),
  });
  await dom.flush();
  return dom;
}

/**
 * HTML de una página ya pintada por otra copia: conserva los elementos y
 * pierde los escuchadores, como al recargar la extensión.
 * @returns {Promise<string>} Contenido de `<body>`.
 */
async function paintedHtml() {
  const dom = await load(GUIDE_HTML + MINI_GUIDE_HTML + SUBSCRIPTION_CARD_HTML);
  dom.document.querySelector(`${GUIDE} [aria-label="Opciones"]`).click();
  const { document } = dom;
  for (const selector of [GUIDE, MINI, MENU, CONTROL]) {
    assert.ok(document.querySelector(selector), selector);
  }
  // Un aviso, un desplegable y una marca de otra copia
  document.body.insertAdjacentHTML(
    "beforeend",
    `<div id="youtube-groups-toast" class="youtube-groups__toast"></div>
     <div class="action-button youtube-groups__playlist-dropdown"></div>`,
  );
  document
    .querySelector("ytd-thumbnail")
    .classList.add("youtube-groups__new-host");
  return document.body.innerHTML;
}

test("al arrancar sobre una copia anterior, lo suyo se rehace una vez y responde", async () => {
  const { document, flush, messages } = await load(await paintedHtml());
  for (const selector of [GUIDE, MINI, CONTROL]) {
    assert.strictEqual(document.querySelectorAll(selector).length, 1, selector);
  }

  document.querySelector(".youtube-groups__guide-create").click();
  assert.strictEqual(
    document.querySelector(".youtube-groups__guide-form").hidden,
    false,
  );
  document.querySelector(".youtube-groups__guide-edit").click();
  assert.ok(messages.some((m) => m.type === "youtube-groups:open-editor"));

  document.querySelector(".youtube-groups__guide-enter").click();
  const back = document.querySelector(".youtube-groups__guide-back");
  assert.strictEqual(back.hidden, false);
  back.click();
  assert.strictEqual(back.hidden, true);

  document.querySelector(`${GUIDE} [data-group-id="A"]`).click();
  await flush();
  const clear = document.querySelector(".youtube-groups__guide-clear");
  assert.strictEqual(clear.disabled, false);
  clear.click();
  await flush();
  assert.strictEqual(clear.disabled, true);

  for (const panel of [GUIDE, MINI]) {
    const gear = document.querySelector(`${panel} [aria-label="Opciones"]`);
    gear.click();
    assert.strictEqual(document.querySelectorAll(MENU).length, 1);
    assert.strictEqual(document.querySelector(MENU).hidden, false, panel);
    gear.click();
    assert.strictEqual(document.querySelector(MENU).hidden, true, panel);
  }
});

test("al arrancar se quitan los restos sueltos y se conserva lo de YouTube", async () => {
  const { document } = await load(await paintedHtml());
  assert.strictEqual(document.querySelector("#youtube-groups-toast"), null);
  assert.strictEqual(
    document.querySelector("body > .youtube-groups__playlist-dropdown"),
    null,
  );
  for (const selector of [
    "ytd-guide-renderer #sections",
    "ytd-mini-guide-renderer > #items",
    "ytd-rich-item-renderer ytd-thumbnail a#thumbnail",
    "#video-title",
  ]) {
    assert.ok(document.querySelector(selector), selector);
  }
});
