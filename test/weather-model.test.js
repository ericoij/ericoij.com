const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const vm = require("node:vm");

test("IGRA parser converts tenths of m/s without treating wind as knots", async () => {
  const { parseLatest500Hpa } = await import("../scripts/update-weather-model.mjs");
  const header = "#USM00072489 2026 07 25 12 1106  276 ncdc-nws           395681 -1197966";
  const level = "10  1456  50000  5913B  -78B  775    32   186   180 ";
  const observation = parseLatest500Hpa(`${header}\n${level}`, "Reno, NV");
  assert.equal(observation.windSpeedMs, 18);
  assert.equal(observation.windDirectionDeg, 186);
  assert.ok(Math.abs(observation.temperatureC - -7.8) < 0.001);
  assert.equal(observation.relativeHumidityPct, 77.5);
  assert.ok(Math.abs(observation.uMs - 1.8815) < 0.01);
  assert.ok(Math.abs(observation.vMs - 17.9014) < 0.01);
});

test("weather page renders a map from valid upper-air observations", async () => {
  const source = await fs.readFile("public/weather-model.js", "utf8");
  const drawingCalls = [];
  const context = new Proxy(
    { setTransform() {}, fillText: (...args) => drawingCalls.push(args) },
    { get: (target, property) => target[property] || (() => {}) },
  );
  const canvas = {
    getContext: () => context,
    getBoundingClientRect: () => ({ width: 900, height: 600 }),
    parentElement: { clientWidth: 900 },
  };
  const elements = new Map();
  const document = {
    querySelector(selector) {
      if (selector === "#wind-map") return canvas;
      if (!elements.has(selector)) {
        elements.set(selector, { classList: { add() {} } });
      }
      return elements.get(selector);
    },
  };
  const data = {
    generatedAt: "2026-07-25T12:00:00.000Z",
    observationTime: "2026-07-25T12:00:00.000Z",
    summary: { averageWindSpeedMph: 40, strongestWindSpeedMph: 70 },
    stations: [{
      id: "USM00072489",
      name: "Reno, NV",
      latitude: 39.5681,
      longitude: -119.7966,
      uMs: 1.88,
      vMs: 17.9,
      geopotentialHeightM: 5800,
    }],
  };

  vm.runInNewContext(source, {
    document,
    window: { devicePixelRatio: 1, addEventListener() {} },
    fetch: async () => ({ ok: true, json: async () => data }),
    console,
    setTimeout,
    clearTimeout,
  });
  await new Promise((resolve) => setImmediate(resolve));

  assert.ok(drawingCalls.some(([label]) => label === "Reno"));
  assert.equal(elements.get("#data-status").textContent, "Latest NOAA sounding");
});
