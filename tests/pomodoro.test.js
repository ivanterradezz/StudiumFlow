import { test } from "node:test";
import assert from "node:assert/strict";
import { Pomodoro } from "../src/lib/pomodoro.js";

test("Pomodoro: pausa, descanso corto, descanso largo y siguiente ciclo", () => {
  const timer = new Pomodoro({
    focus: 2,
    short: 1,
    long: 3,
    cycles: 2,
    autoBreak: false,
    autoFocus: false,
  });
  assert.equal(timer.start(null, 0), false);
  timer.start(7, 0);
  timer.pause(30000);
  assert.equal(timer.remaining, 90);
  assert.equal(timer.running, false);
  timer.start(7, 100000);
  assert.equal(timer.tick(189999), null);
  assert.equal(
    timer.tick(190000, () => "round-one"),
    "focus",
  );
  assert.equal(timer.phase, "short");
  assert.equal(timer.remaining, 60);
  assert.equal(timer.completed, 1);
  assert.equal(timer.running, false);
  assert.deepEqual(timer.queue, [
    { subject_id: 7, minutes: 2, client_id: "round-one" },
  ]);
  timer.start(null, 200000);
  assert.equal(timer.tick(260000), "short");
  assert.equal(timer.phase, "focus");
  assert.equal(timer.queue.length, 1);
  timer.start(8, 300000);
  timer.tick(420000, () => "round-two");
  assert.equal(timer.phase, "long");
  assert.equal(timer.remaining, 180);
  assert.equal(timer.completed, 2);
  timer.skipBreak();
  assert.equal(timer.phase, "focus");
  assert.equal(timer.running, false);
  assert.equal(timer.queue.length, 2);
  timer.reset();
  assert.equal(timer.completed, 0);
  assert.equal(timer.queue.length, 2);
});
test("Pomodoro: restaurar una sesión, guardar una sola vez y reanudar automáticamente", () => {
  const config = {
    focus: 1,
    short: 1,
    long: 2,
    cycles: 2,
    autoBreak: true,
    autoFocus: true,
  };
  const first = new Pomodoro(config);
  first.start(12, 0);
  const timer = new Pomodoro(
    config,
    JSON.parse(JSON.stringify(first.snapshot())),
  );
  assert.equal(
    timer.tick(60000, () => "unique-session"),
    "focus",
  );
  assert.equal(timer.phase, "short");
  assert.equal(timer.running, true);
  assert.equal(timer.tick(60000), null);
  assert.equal(timer.queue.length, 1);
  const restored = new Pomodoro(config, timer.snapshot());
  assert.equal(restored.tick(120000), "short");
  assert.equal(restored.phase, "focus");
  assert.equal(restored.running, true);
  assert.equal(restored.subjectId, 12);
  // Volver tras horas cerradas completa una sola fase; no simula rondas inexistentes.
  restored.tick(9999999, () => "next-session");
  assert.equal(restored.completed, 2);
  assert.equal(restored.queue.length, 2);
  assert.equal(restored.phase, "long");
});
