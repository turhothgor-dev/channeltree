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
  SUBSCRIPTION_CARD_HTML,
  CHANNEL_RESULT_HTML,
} = require("./helpers/youtube-fixtures");

const CONTROL = ".youtube-groups__subscription-control";

/**
 * Pulsa el botón de la guía cuyo nombre empieza por `text`.
 * @param {Document} document - Documento.
 * @param {string} text - Principio del nombre.
 */
function clickGuideItem(document, text) {
  const button = Array.from(
    document.querySelectorAll(".youtube-groups__guide-item"),
  ).find((item) => item.textContent.trim().startsWith(text));
  assert.ok(button, `no hay botón de guía "${text}"`);
  button.click();
}

/**
 * Crea el componente de tarjetas solo, con un contexto mínimo.
 * @param {Object} dom - Resultado de `loadDom`.
 * @returns {Object} API del componente.
 */
function createCards(dom, stateOverrides = {}) {
  const Cards = dom.global("YouTubeGroupsCards");
  return Cards.create({
    state: {
      settings: dom.global("YouTubeGroupsSettings").DEFAULT_SETTINGS,
      activeSelection: [],
      activeSelectionUrls: null,
      advancedFilters: { duration: "any", age: "any", views: "any" },
      watchedVideos: null,
      ...stateOverrides,
    },
    watched: {
      applyWatchedToCard() {},
      updateWatchedButton() {},
      toggleVideoWatched() {},
    },
    dropdowns: {},
  });
}

test("YouTubeGroupsCards.create no toca el DOM", () => {
  const scripts = manifestScripts().filter((file) => file !== "content.js");
  const dom = loadDom({ html: SUBSCRIPTION_CARD_HTML, scripts });
  const before = dom.document.body.innerHTML;

  assert.strictEqual(
    typeof dom.global("YouTubeGroupsCards").create,
    "function",
  );
  const cards = createCards(dom);

  assert.strictEqual(dom.document.body.innerHTML, before);
  assert.strictEqual(typeof cards.scanDocument, "function");
  assert.strictEqual(typeof cards.resetDetectedCards, "function");
});

test("resetDetectedCards y scanDocument vuelven a procesar una tarjeta cuyo enlace de canal ha cambiado", async () => {
  const scripts = manifestScripts().filter((file) => file !== "content.js");
  const dom = loadDom({ html: SUBSCRIPTION_CARD_HTML, scripts });
  const cards = createCards(dom);
  const card = dom.document.querySelector("ytd-rich-item-renderer");

  cards.scanDocument();
  await dom.flush();
  assert.strictEqual(card.dataset.youtubeGroupsChannelUrl, CHANNEL_URL);

  // YouTube reutiliza la tarjeta para otro canal
  card.querySelector("ytd-channel-name a").setAttribute("href", "/@otro");
  cards.resetDetectedCards();
  cards.scanDocument();
  await dom.flush();
  assert.strictEqual(
    card.dataset.youtubeGroupsChannelUrl,
    "https://www.youtube.com/@otro",
  );
});

test("una tarjeta recibe un único control, hijo de la tarjeta y fuera de la miniatura", async () => {
  const dom = loadDom({ html: SUBSCRIPTION_CARD_HTML });
  await dom.flush();

  const card = dom.document.querySelector("ytd-rich-item-renderer");
  assert.strictEqual(card.querySelectorAll(CONTROL).length, 1);
  const control = card.querySelector(CONTROL);
  assert.strictEqual(control.parentElement, card);
  assert.ok(card.hasAttribute("data-youtube-groups-actions-host"));
  assert.ok(!card.querySelector("ytd-thumbnail").querySelector(CONTROL));
  assert.strictEqual(control.closest("a"), null);

  // Una mutación en la tarjeta la reprocesa sin duplicar el control
  card.appendChild(dom.document.createElement("span"));
  await dom.flush();
  assert.strictEqual(card.querySelectorAll(CONTROL).length, 1);
});

test("si YouTube repinta la miniatura, sigue habiendo un único control en la tarjeta", async () => {
  const dom = loadDom({ html: SUBSCRIPTION_CARD_HTML });
  await dom.flush();

  const card = dom.document.querySelector("ytd-rich-item-renderer");
  card.querySelector("ytd-thumbnail").remove();
  const thumb = dom.document.createElement("ytd-thumbnail");
  thumb.innerHTML = '<a id="thumbnail" href="/watch?v=abc123DEF45"></a>';
  card.prepend(thumb);
  await dom.flush();

  assert.strictEqual(card.querySelectorAll(CONTROL).length, 1);
  assert.strictEqual(card.querySelector(CONTROL).parentElement, card);
});

test("los eventos de paso del ratón de la columna no llegan a la tarjeta y +G sigue abriendo el desplegable", async () => {
  const dom = loadDom({
    html: SUBSCRIPTION_CARD_HTML,
    store: groupsStore([makeGroup("A")]),
  });
  await dom.flush();

  const card = dom.document.querySelector("ytd-rich-item-renderer");
  const seen = [];
  for (const type of ["mouseover", "pointermove"]) {
    card.addEventListener(type, () => seen.push(type));
  }
  const button = card.querySelector(".youtube-groups__subscription-add-button");
  button.dispatchEvent(
    new dom.window.MouseEvent("mouseover", { bubbles: true }),
  );
  button.dispatchEvent(
    new dom.window.MouseEvent("pointermove", { bubbles: true }),
  );
  assert.deepStrictEqual(seen, []);

  button.click();
  await dom.flush();
  assert.ok(
    dom.document.querySelector(".youtube-groups__subscription-dropdown"),
  );
});

const PREVIEW_CLASS = "youtube-groups__card-actions--in-preview";

/**
 * Fija el rectángulo que devuelve `getBoundingClientRect` (jsdom no maqueta).
 * @param {Element} element - Elemento.
 * @param {number} top - Borde superior.
 */
function setRect(element, top) {
  const rect = {
    left: 0,
    right: 100,
    top,
    bottom: top + 100,
    width: 100,
    height: 100,
  };
  element.getBoundingClientRect = () => rect;
}

/**
 * Carga dos tarjetas y una vista previa colocada sobre la primera.
 * @param {Object} [options] - `store` y `previewStyle`.
 */
async function loadPreviewScene({ store, previewStyle = "" } = {}) {
  const dom = loadDom({
    html: SUBSCRIPTION_CARD_HTML + SUBSCRIPTION_CARD_HTML,
    store,
  });
  await dom.flush();
  const [first, second] = dom.document.querySelectorAll(
    "ytd-rich-item-renderer",
  );
  setRect(first, 0);
  setRect(second, 200);
  const preview = dom.document.createElement("ytd-video-preview");
  preview.setAttribute("style", previewStyle);
  setRect(preview, 0);
  preview.hidden = true;
  dom.document.body.appendChild(preview);
  await dom.flush();
  return { dom, first, second, preview };
}

test("la columna pasa a la vista previa mientras está activa sobre su tarjeta y vuelve al ocultarse", async () => {
  const { dom, first, second, preview } = await loadPreviewScene();
  const control = first.querySelector(CONTROL);

  preview.hidden = false;
  await dom.flush();
  assert.strictEqual(control.parentElement, preview);
  assert.strictEqual(preview.lastElementChild, control);
  assert.ok(control.classList.contains(PREVIEW_CLASS));
  assert.strictEqual(dom.document.querySelectorAll(CONTROL).length, 2);

  // Reprocesar la tarjeta no crea una segunda columna
  first.appendChild(dom.document.createElement("span"));
  await dom.flush();
  assert.strictEqual(dom.document.querySelectorAll(CONTROL).length, 2);
  assert.strictEqual(control.parentElement, preview);

  preview.hidden = true;
  await dom.flush();
  assert.strictEqual(control.parentElement, first);
  assert.ok(!control.classList.contains(PREVIEW_CLASS));
  assert.ok(second.querySelector(CONTROL));
});

test("al pasar la vista previa a otra tarjeta, la primera columna vuelve y entra la de la segunda", async () => {
  const { dom, first, second, preview } = await loadPreviewScene();
  const firstControl = first.querySelector(CONTROL);
  const secondControl = second.querySelector(CONTROL);

  preview.hidden = false;
  await dom.flush();
  assert.strictEqual(firstControl.parentElement, preview);

  setRect(preview, 200);
  preview.setAttribute("data-moved", "");
  await dom.flush();
  assert.strictEqual(firstControl.parentElement, first);
  assert.strictEqual(secondControl.parentElement, preview);
  assert.strictEqual(preview.querySelectorAll(CONTROL).length, 1);
});

test("sin vista previa activa no se mueve nada", async () => {
  const { dom, first, second } = await loadPreviewScene();

  dom.document.body.dispatchEvent(
    new dom.window.MouseEvent("mouseover", { bubbles: true }),
  );
  await dom.flush();
  assert.strictEqual(first.querySelector(CONTROL).parentElement, first);
  assert.strictEqual(second.querySelector(CONTROL).parentElement, second);

  const none = loadDom({ html: SUBSCRIPTION_CARD_HTML });
  await none.flush();
  none.document.body.dispatchEvent(
    new none.window.MouseEvent("mouseover", { bubbles: true }),
  );
  await none.flush();
  const card = none.document.querySelector("ytd-rich-item-renderer");
  assert.strictEqual(card.querySelector(CONTROL).parentElement, card);
});

test("un clic en un botón de la columna dentro de la vista previa no llega a la vista previa", async () => {
  const { dom, first, preview } = await loadPreviewScene({
    store: groupsStore([makeGroup("A")]),
  });
  preview.hidden = false;
  await dom.flush();
  const control =
    first.querySelector(CONTROL) || preview.querySelector(CONTROL);
  assert.strictEqual(control.parentElement, preview);

  let reached = 0;
  preview.addEventListener("click", () => reached++);
  const button = control.querySelector(
    ".youtube-groups__subscription-add-button",
  );
  button.click();
  await dom.flush();

  assert.strictEqual(reached, 0);
  assert.ok(
    dom.document.querySelector(".youtube-groups__subscription-dropdown"),
  );
});

test("con el desplegable abierto, ocultar la vista previa devuelve la columna y el desplegable sigue abierto", async () => {
  const { dom, first, preview } = await loadPreviewScene({
    store: groupsStore([makeGroup("A")]),
  });
  preview.hidden = false;
  await dom.flush();
  const control = preview.querySelector(CONTROL);
  control.querySelector(".youtube-groups__subscription-add-button").click();
  await dom.flush();
  const dropdown = dom.document.querySelector(
    ".youtube-groups__subscription-dropdown",
  );
  assert.ok(dropdown);

  preview.hidden = true;
  await dom.flush();
  assert.strictEqual(control.parentElement, first);
  assert.ok(!control.classList.contains(PREVIEW_CLASS));
  const form = dropdown.querySelector(
    ".youtube-groups__subscription-groups-form",
  );
  assert.strictEqual(form.hidden, false);

  dropdown.querySelector(".youtube-groups__subscription-cancel-button").click();
  await dom.flush();
  assert.strictEqual(form.hidden, true);
  assert.strictEqual(control.parentElement, first);
});

test("el atributo de anclaje de la vista previa solo se pone si es static y se quita al devolver la columna", async () => {
  const fixed = await loadPreviewScene({ previewStyle: "position: fixed" });
  fixed.preview.hidden = false;
  await fixed.dom.flush();
  assert.ok(fixed.preview.querySelector(CONTROL));
  assert.ok(!fixed.preview.hasAttribute("data-youtube-groups-preview-host"));

  const plain = await loadPreviewScene({ previewStyle: "position: static" });
  plain.preview.hidden = false;
  await plain.dom.flush();
  assert.ok(plain.preview.hasAttribute("data-youtube-groups-preview-host"));
  plain.preview.hidden = true;
  await plain.dom.flush();
  assert.ok(!plain.preview.hasAttribute("data-youtube-groups-preview-host"));
});

for (const [nombre, store] of [
  ["sin vistos", undefined],
  [
    "con el vídeo visto",
    {
      youtubeWatched: { version: 1, videos: { abc123DEF45: { watchedAt: 1 } } },
    },
  ],
]) {
  test(`una tarjeta con botones se estabiliza y reprocesarla no muta el DOM (${nombre})`, async () => {
    const dom = loadDom({ html: SUBSCRIPTION_CARD_HTML, store });
    await dom.flush();

    const card = dom.document.querySelector("ytd-rich-item-renderer");
    card.appendChild(dom.document.createElement("span"));
    const observer = new dom.window.MutationObserver(() => {});
    observer.observe(card, {
      childList: true,
      subtree: true,
      attributes: true,
      characterData: true,
    });
    observer.takeRecords();
    await dom.flush();

    assert.strictEqual(observer.takeRecords().length, 0);
    observer.disconnect();
  });
}

test('pulsar "Sin grupo" oculta la tarjeta del canal agrupado, deja la de otro y limpiar las muestra', async () => {
  const dom = loadDom({
    url: "https://www.youtube.com/feed/subscriptions",
    html:
      GUIDE_HTML +
      SUBSCRIPTION_CARD_HTML +
      SUBSCRIPTION_CARD_HTML.replace("/@canal", "/@otro"),
    store: groupsStore([
      makeGroup("A", { channels: [{ name: "Canal", url: CHANNEL_URL }] }),
    ]),
  });
  await dom.flush();
  const [grouped, other] = dom.document.querySelectorAll(
    "ytd-rich-item-renderer",
  );

  clickGuideItem(dom.document, "Sin grupo");
  await dom.flush();
  assert.ok(grouped.classList.contains("youtube-groups--hidden"));
  assert.ok(!other.classList.contains("youtube-groups--hidden"));

  dom.document.querySelector(".youtube-groups__guide-clear").click();
  await dom.flush();
  assert.ok(!grouped.classList.contains("youtube-groups--hidden"));
  assert.ok(!other.classList.contains("youtube-groups--hidden"));
});

test("seleccionar otro grupo oculta la tarjeta y limpiar la selección la muestra", async () => {
  const dom = loadDom({
    html: GUIDE_HTML + SUBSCRIPTION_CARD_HTML,
    store: groupsStore([
      makeGroup("A", { channels: [{ name: "Canal", url: CHANNEL_URL }] }),
      makeGroup("B"),
    ]),
  });
  await dom.flush();
  const card = dom.document.querySelector("ytd-rich-item-renderer");
  assert.ok(!card.classList.contains("youtube-groups--hidden"));

  clickGuideItem(dom.document, "B");
  await dom.flush();
  assert.ok(card.classList.contains("youtube-groups--hidden"));

  dom.document.querySelector(".youtube-groups__guide-clear").click();
  await dom.flush();
  assert.ok(!card.classList.contains("youtube-groups--hidden"));
});

for (const [outsideMode, className] of [
  ["dim", "youtube-groups--dimmed"],
  ["hide", "youtube-groups--hidden"],
]) {
  test(`con "Sin grupo" (exclusión) la tarjeta de un canal agrupado queda ${outsideMode} y la de otro canal visible`, async () => {
    const scripts = manifestScripts().filter((file) => file !== "content.js");
    const dom = loadDom({
      html:
        SUBSCRIPTION_CARD_HTML +
        SUBSCRIPTION_CARD_HTML.replace("/@canal", "/@otro"),
      scripts,
    });
    const Settings = dom.global("YouTubeGroupsSettings");
    const cards = createCards(dom, {
      settings: { ...Settings.DEFAULT_SETTINGS, outsideMode },
      activeSelection: ["ungrouped"],
      activeSelectionUrls: new Set([CHANNEL_URL]),
      activeSelectionExclude: true,
    });

    cards.scanDocument();
    await dom.flush();
    const [grouped, other] = dom.document.querySelectorAll(
      "ytd-rich-item-renderer",
    );
    cards.filterAllDetectedCards();

    assert.ok(grouped.classList.contains(className));
    assert.ok(!other.classList.contains("youtube-groups--hidden"));
    assert.ok(!other.classList.contains("youtube-groups--dimmed"));
  });
}

const STRIPE_CLASS = "youtube-groups--group-stripe";
const STRIPE_PROPERTY = "--yg-group-stripe";
const CHANNEL = { name: "Canal", url: CHANNEL_URL };

test("la tarjeta de un canal de un grupo con color recibe la línea de color", async () => {
  const dom = loadDom({
    html: SUBSCRIPTION_CARD_HTML,
    store: groupsStore([
      makeGroup("A", { channels: [CHANNEL], color: "#2196F3" }),
    ]),
  });
  await dom.flush();
  const card = dom.document.querySelector("ytd-rich-item-renderer");

  assert.ok(card.classList.contains(STRIPE_CLASS));
  assert.strictEqual(
    card.style.getPropertyValue(STRIPE_PROPERTY),
    "linear-gradient(to right, #2196f3 0% 100%)",
  );
});

test("un canal en dos grupos con colores distintos da dos segmentos", async () => {
  const dom = loadDom({
    html: SUBSCRIPTION_CARD_HTML,
    store: groupsStore([
      makeGroup("A", { channels: [CHANNEL], color: "#2196f3" }),
      makeGroup("B", { channels: [CHANNEL], color: "#f44336" }),
    ]),
  });
  await dom.flush();
  const card = dom.document.querySelector("ytd-rich-item-renderer");

  assert.strictEqual(
    card.style.getPropertyValue(STRIPE_PROPERTY),
    "linear-gradient(to right, #2196f3 0% 50%, #f44336 50% 100%)",
  );
});

test("un canal en un grupo sin color no recibe la línea", async () => {
  const dom = loadDom({
    html: SUBSCRIPTION_CARD_HTML,
    store: groupsStore([makeGroup("A", { channels: [CHANNEL] })]),
  });
  await dom.flush();
  const card = dom.document.querySelector("ytd-rich-item-renderer");

  assert.ok(!card.classList.contains(STRIPE_CLASS));
  assert.strictEqual(card.style.getPropertyValue(STRIPE_PROPERTY), "");
});

test("fuera de suscripciones la tarjeta no recibe la línea", async () => {
  const dom = loadDom({
    url: "https://www.youtube.com/",
    html: SUBSCRIPTION_CARD_HTML,
    store: groupsStore([
      makeGroup("A", { channels: [CHANNEL], color: "#2196f3" }),
    ]),
  });
  await dom.flush();
  const card = dom.document.querySelector("ytd-rich-item-renderer");

  assert.ok(!card.classList.contains(STRIPE_CLASS));
  assert.strictEqual(card.style.getPropertyValue(STRIPE_PROPERTY), "");
});

test("reprocesar una tarjeta con línea no produce mutaciones de atributos", async () => {
  const dom = loadDom({
    html: SUBSCRIPTION_CARD_HTML,
    store: groupsStore([
      makeGroup("A", { channels: [CHANNEL], color: "#2196f3" }),
    ]),
  });
  await dom.flush();
  const card = dom.document.querySelector("ytd-rich-item-renderer");
  assert.ok(card.classList.contains(STRIPE_CLASS));

  card.appendChild(dom.document.createElement("span"));
  const observer = new dom.window.MutationObserver(() => {});
  observer.observe(card, { attributes: true });
  observer.takeRecords();
  await dom.flush();

  assert.strictEqual(observer.takeRecords().length, 0);
  observer.disconnect();
});

test("cambiar el color del grupo actualiza la línea y los botones y el filtro siguen", async () => {
  const dom = loadDom({
    html: GUIDE_HTML + SUBSCRIPTION_CARD_HTML,
    store: groupsStore([
      makeGroup("A", { channels: [CHANNEL], color: "#2196f3" }),
      makeGroup("B"),
    ]),
  });
  await dom.flush();
  const card = dom.document.querySelector("ytd-rich-item-renderer");
  assert.ok(card.querySelector(CONTROL));

  await dom.browser.storage.local.set(
    groupsStore([
      makeGroup("A", { channels: [CHANNEL], color: "#4caf50" }),
      makeGroup("B"),
    ]),
  );
  await dom.flush();
  assert.strictEqual(
    card.style.getPropertyValue(STRIPE_PROPERTY),
    "linear-gradient(to right, #4caf50 0% 100%)",
  );
  assert.ok(card.querySelector(CONTROL));

  clickGuideItem(dom.document, "B");
  await dom.flush();
  assert.ok(card.classList.contains("youtube-groups--hidden"));
});

test("un resultado de canal en búsqueda recibe solo Añadir a grupo", async () => {
  const dom = loadDom({
    url: "https://www.youtube.com/results?search_query=canal",
    html: CHANNEL_RESULT_HTML,
  });
  await dom.flush();

  const result = dom.document.querySelector("ytd-channel-renderer");
  const controls = result.querySelectorAll(CONTROL);
  assert.strictEqual(controls.length, 1);
  assert.strictEqual(controls[0].querySelectorAll("button").length, 1);
  assert.strictEqual(
    controls[0].querySelector("button").textContent,
    "Añadir a grupo",
  );
});

/**
 * Almacenamiento con el canal de ejemplo oculto.
 * @param {Object} [extra] - Claves adicionales.
 * @returns {Object} Contenido de `store`.
 */
function hiddenStore(extra = {}) {
  return {
    youtubeHiddenChannels: {
      version: 1,
      channels: {
        [CHANNEL_URL]: { name: "Canal", url: CHANNEL_URL, hiddenAt: 1 },
      },
    },
    ...extra,
  };
}

const HIDDEN_CLASS = "youtube-groups--hidden";
const OTHER_CARD_HTML = SUBSCRIPTION_CARD_HTML.replace("/@canal", "/@otro");

for (const [path, expected] of [
  ["/", true],
  ["/results?search_query=x", true],
  ["/feed/subscriptions", false],
]) {
  test(`un canal oculto ${expected ? "oculta" : "no oculta"} sus tarjetas en ${path}`, async () => {
    const dom = loadDom({
      url: `https://www.youtube.com${path}`,
      html: SUBSCRIPTION_CARD_HTML + OTHER_CARD_HTML,
      store: hiddenStore({
        youtubeSettings: { version: 1, settings: { outsideMode: "dim" } },
      }),
    });
    await dom.flush();
    const [hidden, other] = dom.document.querySelectorAll(
      "ytd-rich-item-renderer",
    );

    assert.strictEqual(hidden.classList.contains(HIDDEN_CLASS), expected);
    assert.ok(!other.classList.contains(HIDDEN_CLASS));
  });
}

test("en /watch una recomendación sin enlace de canal cuyo nombre es el de un canal oculto queda oculta", async () => {
  const lockup = (name) => `
    <yt-lockup-view-model>
      <a href="/watch?v=${"x".repeat(11)}">Vídeo</a>
      <yt-content-metadata-view-model><div><span>${name}</span></div></yt-content-metadata-view-model>
    </yt-lockup-view-model>`;
  const dom = loadDom({
    url: "https://www.youtube.com/watch?v=abc123DEF45",
    html: lockup("Canal") + lockup("Otro canal"),
    store: hiddenStore(),
  });
  await dom.flush();
  const [hidden, other] = dom.document.querySelectorAll("yt-lockup-view-model");

  assert.ok(hidden.classList.contains(HIDDEN_CLASS));
  assert.ok(!other.classList.contains(HIDDEN_CLASS));
});

test("quitar el canal de los ocultos vuelve a mostrar la tarjeta sin recargar", async () => {
  const dom = loadDom({
    url: "https://www.youtube.com/",
    html: SUBSCRIPTION_CARD_HTML,
    store: hiddenStore(),
  });
  await dom.flush();
  const card = dom.document.querySelector("ytd-rich-item-renderer");
  assert.ok(card.classList.contains(HIDDEN_CLASS));

  await dom.browser.storage.local.set({
    youtubeHiddenChannels: { version: 1, channels: {} },
  });
  await dom.flush();

  assert.ok(!card.classList.contains(HIDDEN_CLASS));
});
