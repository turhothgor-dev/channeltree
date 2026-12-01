// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Javier López Diego

"use strict";

const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

// Plan 2026-12-01 (ADR 0051): vídeos por fila en suscripciones.
const ROOT = path.join(__dirname, "..");

function parseRules(relativePath) {
  return fs
    .readFileSync(path.join(ROOT, relativePath), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .split("}")
    .map((chunk) => chunk.split("{"))
    .filter((parts) => parts.length >= 2)
    .map((parts) => ({
      selector: parts[parts.length - 2].replace(/\s+/g, " ").trim(),
      body: parts[parts.length - 1].replace(/\s+/g, " ").trim(),
    }));
}

const RULES = parseRules("ui/grid-layout.css");

test("hay una regla por cada N de 3, 5 y 8 que fija las columnas con !important", () => {
  for (const n of [3, 5, 8]) {
    const found = RULES.find(
      (r) =>
        r.selector ===
          `html[data-youtube-groups-videos-per-row="${n}"] ytd-rich-grid-renderer` &&
        r.body.includes(`--ytd-rich-grid-items-per-row: ${n} !important`),
    );
    assert.ok(found, `regla para ${n}`);
  }
});

test("todos los selectores quedan bajo el atributo de vídeos por fila", () => {
  assert.ok(RULES.length > 0);
  for (const r of RULES) {
    for (const sel of r.selector.split(",").map((s) => s.trim())) {
      assert.ok(
        sel.startsWith("html[data-youtube-groups-videos-per-row"),
        `selector fuera del atributo: ${sel}`,
      );
    }
  }
});
