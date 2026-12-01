// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Javier López Diego

"use strict";

const test = require("node:test");
const assert = require("node:assert");
const { loadModules } = require("./helpers/load-modules");

test("getPageType clasifica las rutas conocidas", () => {
  const { YouTubeGroupsPages } = loadModules();
  const cases = {
    "/": "home",
    "/feed/subscriptions": "subscriptions",
    "/feed/channels": "channels",
    "/results": "search",
    "/watch": "watch",
    "/shorts/abc123": "shorts",
    "/@canal": "channel",
    "/@canal/videos": "channel",
    "/channel/UC123": "channel",
    "/channel/UC123/videos": "channel",
    "/c/canal": "channel",
    "/c/canal/featured": "channel",
    "/user/canal": "channel",
    "/user/canal/videos": "channel",
  };

  for (const [pathname, type] of Object.entries(cases)) {
    assert.strictEqual(
      YouTubeGroupsPages.getPageType(pathname),
      type,
      pathname,
    );
  }
});

test("getPageType trata /live/<id> como watch", () => {
  const { YouTubeGroupsPages: P } = loadModules();

  assert.strictEqual(P.getPageType("/live/abc"), "watch");
  assert.strictEqual(P.getPageType("/live/abc/"), "watch");
  assert.strictEqual(P.getPageType("/live"), "other");
  assert.strictEqual(P.getPageType("/@canal/live"), "channel");
  assert.strictEqual(
    P.shouldPinGuide(P.getPageType("/live/abc"), 1400, false),
    false,
  );
});

test("getNavigationPathname devuelve la ruta de destino o null", () => {
  const { YouTubeGroupsPages: P } = loadModules();
  const origin = "https://www.youtube.com";

  assert.strictEqual(P.getNavigationPathname("/watch?v=x", origin), "/watch");
  assert.strictEqual(
    P.getNavigationPathname(
      "https://www.youtube.com/feed/subscriptions",
      origin,
    ),
    "/feed/subscriptions",
  );
  for (const value of [undefined, 123, "http://["]) {
    assert.strictEqual(
      P.getNavigationPathname(value, origin),
      null,
      String(value),
    );
  }
});

test("getPageType devuelve other para el resto de rutas", () => {
  const { YouTubeGroupsPages } = loadModules();

  for (const pathname of [
    "/shorts/",
    "/shorts",
    "/feed/history",
    "/playlist",
    "/@",
    "/channel",
    "",
    undefined,
    null,
  ]) {
    assert.strictEqual(
      YouTubeGroupsPages.getPageType(pathname),
      "other",
      String(pathname),
    );
  }
});

test("getChannelUrlFromPath devuelve el canal de la página o null", () => {
  const { YouTubeGroupsPages } = loadModules();
  const origin = "https://www.youtube.com";
  const cases = {
    "/@foo/videos": `${origin}/@foo`,
    "/@foo": `${origin}/@foo`,
    "/@foo/": `${origin}/@foo`,
    "/channel/UCabc/shorts": `${origin}/channel/UCabc`,
    "/@%C3%B1u/videos": `${origin}/@%C3%B1u`,
    "/watch": null,
    "/": null,
    "/shorts/abc": null,
    [undefined]: null,
  };
  for (const [pathname, expected] of Object.entries(cases)) {
    assert.strictEqual(
      YouTubeGroupsPages.getChannelUrlFromPath(
        pathname === "undefined" ? undefined : pathname,
        origin,
      ),
      expected,
      pathname,
    );
  }
});

test("shouldHideChannels es true solo en inicio, búsqueda y watch", () => {
  const { YouTubeGroupsPages } = loadModules();

  for (const type of ["home", "search", "watch"]) {
    assert.strictEqual(YouTubeGroupsPages.shouldHideChannels(type), true, type);
  }
  for (const type of [
    "subscriptions",
    "channels",
    "channel",
    "shorts",
    "other",
    undefined,
  ]) {
    assert.strictEqual(
      YouTubeGroupsPages.shouldHideChannels(type),
      false,
      type,
    );
  }
});

test("shouldNoteNewVideos es true en inicio, suscripciones, búsqueda, watch y canal", () => {
  const { YouTubeGroupsPages } = loadModules();

  for (const type of ["home", "subscriptions", "search", "watch", "channel"]) {
    assert.strictEqual(
      YouTubeGroupsPages.shouldNoteNewVideos(type),
      true,
      type,
    );
  }
  for (const type of ["channels", "shorts", "other", undefined]) {
    assert.strictEqual(
      YouTubeGroupsPages.shouldNoteNewVideos(type),
      false,
      type,
    );
  }
});

test("shouldShowCardControls es true solo en inicio, suscripciones, búsqueda y watch", () => {
  const { YouTubeGroupsPages } = loadModules();

  for (const type of ["home", "subscriptions", "search", "watch"]) {
    assert.strictEqual(YouTubeGroupsPages.shouldShowCardControls(type), true);
  }
  for (const type of ["shorts", "channel", "channels", "other", undefined]) {
    assert.strictEqual(YouTubeGroupsPages.shouldShowCardControls(type), false);
  }
});

test("shouldPinGuide fija la guía solo en suscripciones, con ancho suficiente y sin pantalla completa", () => {
  const { YouTubeGroupsPages: P } = loadModules();

  assert.strictEqual(P.PINNED_GUIDE_MIN_WIDTH, 792);
  assert.strictEqual(P.shouldPinGuide("subscriptions", 792, false), true);
  assert.strictEqual(P.shouldPinGuide("subscriptions", 1400, false), true);
  assert.strictEqual(P.shouldPinGuide("subscriptions", 791, false), false);
  assert.strictEqual(P.shouldPinGuide("subscriptions", 1400, true), false);
  for (const type of [
    "home",
    "search",
    "shorts",
    "channel",
    "channels",
    "other",
    "watch",
  ]) {
    assert.strictEqual(P.shouldPinGuide(type, 1400, false), false, type);
  }
});

test("getVideosPerRow devuelve 3, 5 u 8 solo en suscripciones", () => {
  const { YouTubeGroupsPages: P } = loadModules();

  for (const n of [3, 5, 8]) {
    assert.strictEqual(P.getVideosPerRow("subscriptions", n), n);
  }
  for (const value of [0, 4, "5", -1, null, undefined]) {
    assert.strictEqual(
      P.getVideosPerRow("subscriptions", value),
      null,
      String(value),
    );
  }
  for (const type of ["home", "channels", "watch", "channel", undefined]) {
    assert.strictEqual(P.getVideosPerRow(type, 5), null, String(type));
  }
});

test("shouldShowPlayerControls solo muestra los botones en watch pausado, sin pantalla completa ni anuncio", () => {
  const { YouTubeGroupsPages: P } = loadModules();
  const base = { pageType: "watch", paused: true };

  assert.strictEqual(P.shouldShowPlayerControls(base), true);
  assert.strictEqual(
    P.shouldShowPlayerControls({
      ...base,
      fullscreen: false,
      adShowing: false,
    }),
    true,
  );
  assert.strictEqual(
    P.shouldShowPlayerControls({ ...base, paused: false }),
    false,
  );
  assert.strictEqual(
    P.shouldShowPlayerControls({ ...base, fullscreen: true }),
    false,
  );
  assert.strictEqual(
    P.shouldShowPlayerControls({ ...base, adShowing: true }),
    false,
  );
  for (const type of [
    "home",
    "subscriptions",
    "shorts",
    "search",
    "channel",
    "other",
  ]) {
    assert.strictEqual(
      P.shouldShowPlayerControls({ pageType: type, paused: true }),
      false,
      type,
    );
  }
  assert.strictEqual(
    P.shouldShowPlayerControls({ pageType: "watch", paused: undefined }),
    false,
  );
  assert.strictEqual(P.shouldShowPlayerControls(), false);
  assert.strictEqual(P.shouldShowPlayerControls(null), false);
});

test("shouldShowShortsControls muestra los botones en shorts con reel activo, sin pantalla completa ni anuncio", () => {
  const { YouTubeGroupsPages: P } = loadModules();
  const base = { pageType: "shorts", hasActiveReel: true };

  assert.strictEqual(P.shouldShowShortsControls(base), true);
  assert.strictEqual(
    P.shouldShowShortsControls({
      ...base,
      fullscreen: false,
      adShowing: false,
    }),
    true,
  );
  assert.strictEqual(
    P.shouldShowShortsControls({ ...base, paused: false }),
    true,
  );
  assert.strictEqual(
    P.shouldShowShortsControls({ ...base, paused: true }),
    true,
  );
  assert.strictEqual(P.shouldShowShortsControls({ pageType: "shorts" }), false);
  assert.strictEqual(
    P.shouldShowShortsControls({ ...base, hasActiveReel: false }),
    false,
  );
  assert.strictEqual(
    P.shouldShowShortsControls({ ...base, fullscreen: true }),
    false,
  );
  assert.strictEqual(
    P.shouldShowShortsControls({ ...base, adShowing: true }),
    false,
  );
  for (const type of [
    "watch",
    "home",
    "subscriptions",
    "search",
    "channel",
    "other",
    undefined,
  ]) {
    assert.strictEqual(
      P.shouldShowShortsControls({ pageType: type, hasActiveReel: true }),
      false,
      String(type),
    );
  }
  assert.strictEqual(P.shouldShowShortsControls(), false);
  assert.strictEqual(P.shouldShowShortsControls(null), false);
});
