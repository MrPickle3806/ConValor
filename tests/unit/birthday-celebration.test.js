"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const { JSDOM } = require("jsdom");

test("a cada abertura há novo sorteio, com descarte do efeito anterior e respeito a movimento reduzido", t => {
  const { window } = new JSDOM("", { runScripts: "outside-only", pretendToBeVisual: true });
  t.after(() => window.close());
  const motion = new window.EventTarget();
  window.matchMedia = () => motion;
  const frames = new Map();
  let id = 0;
  window.requestAnimationFrame = fn => { frames.set(++id, fn); return id; };
  window.cancelAnimationFrame = key => frames.delete(key);
  let draws = 0;
  const gradient = () => ({ addColorStop() {} });
  window.HTMLCanvasElement.prototype.getContext = () => ({
    setTransform() {}, clearRect() {}, translate() {}, scale() {}, rotate() {},
    save() {}, restore() {}, beginPath() {}, closePath() {}, moveTo() {}, lineTo() {},
    bezierCurveTo() {}, quadraticCurveTo() {}, arc() {}, ellipse() {},
    createLinearGradient: gradient, createRadialGradient: gradient,
    fillRect() { draws++; }, fill() { draws++; }, stroke() { draws++; }
  });
  window.CV = {};
  window.eval(readFileSync(path.join(__dirname, "../../src/views/birthday-celebration.js"), "utf8"));
  const { play } = window.CV.BirthdayCelebration;
  const effects = ["confetti", "balloons", "fireworks", "stars"];
  for (const [index, effect] of effects.entries()) {
    window.Math.random = () => (index + 0.5) / effects.length;
    play();
    const layers = window.document.querySelectorAll(".birthday-celebration");
    assert.equal(layers.length, 1);
    assert.equal(layers[0].dataset.birthdayEffect, effect);
    assert.equal(layers[0].getAttribute("aria-hidden"), "true");
    draws = 0;
    tick(0);
    tick(1100);
    assert.ok(draws > 0);
    assert.equal(frames.size, 1);
  }
  const assertStopped = () => {
    assert.equal(frames.size, 0);
    assert.equal(window.document.querySelector(".birthday-celebration"), null);
  };
  function tick(ms) {
    const callback = frames.get(id);
    frames.delete(id);
    callback(ms);
  }
  tick(4300);
  assertStopped();
  play();
  window.document.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape" }));
  assertStopped();
  play();
  motion.matches = true;
  motion.dispatchEvent(new window.Event("change"));
  assertStopped();
  play();
  assertStopped();
});
