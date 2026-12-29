// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Javier López Diego

"use strict";

const test = require("node:test");
const assert = require("node:assert");
const { loadDom, manifestScripts } = require("./helpers/load-dom");
const {
  CHANNEL_URL,
  makeGroup,
  groupsStore,
  GUIDE_HTML,
  MINI_GUIDE_HTML,
} = require("./helpers/youtube-fixtures");

const MINI = "#youtube-groups-mini-guide";
const HOME = "https://www.youtube.com/";
const PENDING_KEY = "youtubeGroupsPendingFilter";

/**
 * Grupos de prueba: "Cocina" (sin icono, con color, un canal y el subgrupo A1)
 * y "Música" (con icono).
 * @returns {Object[]} Grupos.
 */
function miniGroups() {
  return [
    makeGroup("A", {
      name: "Cocina",
      color: "#2196F3",
      channels: [{ name: "Canal", url: CHANNEL_URL }],
      subgroups: [makeGroup("A1")],
    }),
    { ...makeGroup("B", { name: "Música" }), icon: "surf" },
  ];
}

/**
 * Carga una página con la guía colapsada, sin la completa.
 * @param {Object} [options] - Opciones de loadDom.
 * @returns {Promise<Object>} El resultado de loadDom, ya estabilizado.
 */
async function loadMini(options = {}) {
  const dom = loadDom({
    html: MINI_GUIDE_HTML,
    store: groupsStore(miniGroups()),
    ...options,
  });
  await dom.flush();
  return dom;
}

const button = (dom, id) =>
  dom.document.querySelector(`${MINI} [data-mini-group-id="${id}"]`);
const clearButton = (dom) =>
  dom.document.querySelector(`${MINI} .youtube-groups__mini-guide-clear`);
const isActive = (element) =>
  element.classList.contains("youtube-groups__mini-guide-group--active");

test("la barra va tras los iconos de YouTube, aunque no exista la guía completa", async () => {
  const dom = await loadMini();
  assert.strictEqual(dom.document.querySelector("ytd-guide-renderer"), null);
  const bar = dom.document.querySelector(MINI);
  assert.strictEqual(bar.previousElementSibling.id, "items");
  assert.strictEqual(bar.parentElement.localName, "ytd-mini-guide-renderer");
  assert.strictEqual(bar.firstElementChild, clearButton(dom));
  assert.deepStrictEqual(
    [...bar.querySelectorAll("button")].map((b) =>
      b.getAttribute("aria-label"),
    ),
    ["Limpiar selección", "Cocina", "Música", "Opciones"],
  );
});

test("sin guía colapsada no hay barra; sin grupos quedan quitar filtros y opciones", async () => {
  const full = await loadMini({ html: GUIDE_HTML });
  assert.strictEqual(full.document.querySelector(MINI), null);

  const dom = await loadMini({ store: groupsStore([]) });
  const labels = () =>
    [...dom.document.querySelectorAll(`${MINI} button`)].map((b) =>
      b.getAttribute("aria-label"),
    );
  assert.deepStrictEqual(labels(), ["Limpiar selección", "Opciones"]);

  await dom.browser.storage.local.set(groupsStore(miniGroups()));
  await dom.flush();
  assert.ok(button(dom, "A"));
  await dom.browser.storage.local.set(groupsStore([]));
  await dom.flush();
  assert.deepStrictEqual(labels(), ["Limpiar selección", "Opciones"]);
});

test("Sin grupo sale bajo los grupos solo si hay suscripciones sin grupo, y filtra", async () => {
  const other = "https://www.youtube.com/@otro";
  const subscription = (url) => ({ name: url, url, firstSeen: 1 });
  const stored = (...urls) => ({
    youtubeSubscriptions: {
      version: 1,
      channels: Object.fromEntries(urls.map((url) => [url, subscription(url)])),
    },
  });
  const dom = await loadMini({
    store: { ...groupsStore(miniGroups()), ...stored(CHANNEL_URL, other) },
  });
  const ungrouped = () =>
    dom.document.querySelector(`${MINI} .youtube-groups__mini-guide-ungrouped`);
  assert.strictEqual(ungrouped().previousElementSibling, button(dom, "B"));
  assert.strictEqual(ungrouped().title, "Sin grupo (1)");

  ungrouped().click();
  await dom.flush();
  assert.strictEqual(ungrouped().getAttribute("aria-pressed"), "true");
  assert.ok(isActive(ungrouped()));
  assert.ok(!isActive(button(dom, "A")));

  // Seleccionado sigue a la vista, para poder quitarlo
  await dom.browser.storage.local.set(stored(CHANNEL_URL));
  await dom.flush();
  assert.strictEqual(ungrouped().title, "Sin grupo (0)");
  ungrouped().click();
  await dom.flush();
  assert.strictEqual(ungrouped(), null);
  assert.ok(button(dom, "B"));
});

test("el engranaje de la barra abre y cierra el menú de opciones", async () => {
  const dom = await loadMini();
  const gear = dom.document.querySelector(MINI).lastElementChild;
  assert.strictEqual(gear.getAttribute("aria-label"), "Opciones");
  gear.click();
  const menu = dom.document.querySelector("#youtube-groups-menu");
  assert.strictEqual(menu.hidden, false);
  assert.strictEqual(gear.getAttribute("aria-expanded"), "true");
  gear.click();
  assert.strictEqual(menu.hidden, true);
  assert.strictEqual(gear.getAttribute("aria-expanded"), "false");
});

test("un grupo sin icono muestra sus iniciales y su color; con icono, el icono", async () => {
  const dom = await loadMini();
  const initials = button(dom, "A").querySelector(
    ".youtube-groups__mini-guide-mark--initials",
  );
  assert.strictEqual(initials.textContent, "CO");
  assert.strictEqual(
    initials.style.getPropertyValue("--yg-group-color"),
    "#2196F3",
  );
  assert.strictEqual(button(dom, "A").title, "Cocina");

  assert.ok(button(dom, "B").querySelector("svg"));
  assert.strictEqual(button(dom, "B").textContent, "");
  // El título del icono taparía el nombre del grupo
  assert.strictEqual(button(dom, "B").querySelector("[title]"), null);
});

test("pulsar un grupo lo selecciona, repetir lo quita y el foco se conserva", async () => {
  const dom = await loadMini();
  assert.strictEqual(clearButton(dom).disabled, true);
  const first = button(dom, "A");
  first.focus();
  first.click();
  await dom.flush();
  assert.strictEqual(button(dom, "A"), first, "no se rehace el botón");
  assert.strictEqual(dom.document.activeElement, first);
  assert.strictEqual(first.getAttribute("aria-pressed"), "true");
  assert.ok(isActive(first));
  assert.strictEqual(clearButton(dom).disabled, false);

  first.click();
  await dom.flush();
  assert.strictEqual(first.getAttribute("aria-pressed"), "false");
  assert.ok(!isActive(first));
});

test("quitar filtros limpia la selección", async () => {
  const dom = await loadMini();
  button(dom, "B").click();
  await dom.flush();
  clearButton(dom).click();
  await dom.flush();
  assert.strictEqual(button(dom, "B").getAttribute("aria-pressed"), "false");
  assert.strictEqual(clearButton(dom).disabled, true);
});

test("en inicio, pulsar un grupo guarda el filtro y pulsa Suscripciones de YouTube", async () => {
  const dom = await loadMini({ url: HOME });
  let clicks = 0;
  dom.document
    .querySelector('#items a[href="/feed/subscriptions"]')
    .addEventListener("click", (event) => {
      event.preventDefault();
      clicks += 1;
    });
  button(dom, "A").click();
  await dom.flush();
  assert.strictEqual(clicks, 1);
  assert.deepStrictEqual(
    JSON.parse(dom.window.sessionStorage.getItem(PENDING_KEY)).selection,
    ["group:A"],
  );
});

test("con un subgrupo seleccionado se resalta su grupo, sin marcarlo como pulsado", async () => {
  const dom = await loadMini({ html: GUIDE_HTML + MINI_GUIDE_HTML });
  dom.document.querySelector(".youtube-groups__guide-enter").click();
  await dom.flush();
  dom.document.querySelector('[data-group-id="A1"]').click();
  await dom.flush();
  assert.ok(isActive(button(dom, "A")));
  assert.strictEqual(button(dom, "A").getAttribute("aria-pressed"), "false");
  assert.ok(!isActive(button(dom, "B")));
});

test("si YouTube rehace su guía colapsada, la barra se repone una sola vez", async () => {
  const dom = await loadMini();
  dom.document.querySelector("ytd-mini-guide-renderer").remove();
  await dom.flush();
  assert.strictEqual(dom.document.querySelector(MINI), null);

  dom.document.body.insertAdjacentHTML("beforeend", MINI_GUIDE_HTML);
  await dom.flush();
  assert.strictEqual(dom.document.querySelectorAll(MINI).length, 1);
  assert.ok(button(dom, "A"));

  dom.document.querySelector("ytd-mini-guide-renderer").append("texto");
  await dom.flush();
  assert.strictEqual(dom.document.querySelectorAll(MINI).length, 1);
});

test("cambiar el nombre de un grupo actualiza su botón", async () => {
  const dom = await loadMini();
  const groups = miniGroups();
  groups[0].name = "Viajes";
  await dom.browser.storage.local.set(groupsStore(groups));
  await dom.flush();
  assert.strictEqual(button(dom, "A").title, "Viajes");
  assert.strictEqual(button(dom, "A").textContent, "VI");
});

test("los vídeos nuevos se muestran y bajan sin rehacer los botones", async () => {
  const now = Date.now();
  const video = { channel: CHANNEL_URL, seenAt: now, publishedBefore: now };
  const dom = await loadMini({
    store: {
      ...groupsStore(miniGroups()),
      youtubeNewVideos: {
        version: 1,
        since: now - 1000,
        videos: { aaaaaaaaaaa: video, bbbbbbbbbbb: video },
        visits: {},
      },
    },
  });
  const group = button(dom, "A");
  const count = () =>
    group.querySelector(".youtube-groups__mini-guide-count")?.textContent;
  assert.strictEqual(count(), "2");
  assert.strictEqual(group.getAttribute("aria-description"), "2 vídeos nuevos");

  await dom.browser.storage.local.set({
    youtubeWatched: { version: 1, videos: { aaaaaaaaaaa: 1 } },
  });
  await dom.flush();
  assert.strictEqual(button(dom, "A"), group);
  assert.strictEqual(count(), "1");

  await dom.browser.storage.local.set({
    youtubeWatched: { version: 1, videos: { aaaaaaaaaaa: 1, bbbbbbbbbbb: 1 } },
  });
  await dom.flush();
  assert.strictEqual(count(), undefined);
  assert.strictEqual(group.hasAttribute("aria-description"), false);
});

test("más de 99 vídeos nuevos se muestran como 99+", () => {
  const scripts = manifestScripts().filter((file) => file !== "content.js");
  const dom = loadDom({ html: MINI_GUIDE_HTML, scripts });
  const bar = dom.global("YouTubeGroupsMiniGuide").create({
    state: { activeSelection: [], newVideoCounts: new Map([["A", 100]]) },
  });
  assert.strictEqual(dom.document.querySelector(MINI), null);
  bar.render(miniGroups());
  assert.strictEqual(
    button(dom, "A").querySelector(".youtube-groups__mini-guide-count")
      .textContent,
    "99+",
  );
});

test("las medidas se recalculan al mostrarse la guía y se observa la nueva si YouTube la rehace", () => {
  const scripts = manifestScripts().filter((file) => file !== "content.js");
  const dom = loadDom({ html: MINI_GUIDE_HTML, scripts });
  const observers = [];
  dom.window.ResizeObserver = class {
    constructor(callback) {
      Object.assign(this, { callback, target: null, connected: false });
      observers.push(this);
    }
    observe(target) {
      Object.assign(this, { target, connected: true });
    }
    disconnect() {
      this.connected = false;
    }
  };
  const bar = dom.global("YouTubeGroupsMiniGuide").create({
    state: { activeSelection: [], newVideoCounts: new Map() },
  });
  bar.render(miniGroups());
  bar.render(miniGroups());
  const items = dom.document.querySelector("#items");
  assert.strictEqual(observers.length, 1);
  assert.strictEqual(observers[0].target, items);

  // Pasa de oculta a visible, sin repintar
  items.getBoundingClientRect = () => ({ left: 0, bottom: 278, height: 210 });
  observers[0].callback();
  assert.strictEqual(
    dom.document
      .querySelector(MINI)
      .style.getPropertyValue("--yg-mini-guide-top"),
    "278px",
  );

  dom.document.querySelector("ytd-mini-guide-renderer").remove();
  dom.document.body.insertAdjacentHTML("beforeend", MINI_GUIDE_HTML);
  bar.render(miniGroups());
  assert.strictEqual(observers.length, 2);
  assert.strictEqual(observers[0].connected, false);
  assert.strictEqual(observers[1].target, dom.document.querySelector("#items"));
});

test("la barra se alinea con los iconos de YouTube y recibe el alto que queda", () => {
  const scripts = manifestScripts().filter((file) => file !== "content.js");
  const dom = loadDom({ html: MINI_GUIDE_HTML, scripts });
  const bar = dom.global("YouTubeGroupsMiniGuide").create({
    state: { activeSelection: [], newVideoCounts: new Map() },
  });
  bar.render(miniGroups());
  const section = dom.document.querySelector(MINI);
  const variable = (name) => section.style.getPropertyValue(name);
  assert.strictEqual(variable("--yg-mini-guide-top"), "", "guía oculta");

  dom.document.querySelector("#items").getBoundingClientRect = () => ({
    left: 12,
    bottom: 278,
    height: 210,
  });
  // El margen desplaza la barra, como en el navegador
  section.getBoundingClientRect = () => ({
    left: parseFloat(variable("--yg-mini-guide-offset")) || 0,
  });
  for (let times = 0; times < 2; times += 1) {
    bar.render(miniGroups());
    assert.strictEqual(variable("--yg-mini-guide-top"), "278px");
    assert.strictEqual(variable("--yg-mini-guide-offset"), "12px");
  }
});
