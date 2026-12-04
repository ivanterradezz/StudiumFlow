import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import {
  mkdtempSync,
  rmSync,
  readdirSync,
  readFileSync,
  writeFileSync,
  statSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import storage from "../desktop/storage.cjs";
import { createTimerStorage } from "../src/lib/timer-storage.js";
import { Pomodoro } from "../src/lib/pomodoro.js";

test("Copias: compresión, deduplicación, restauración de datos WAL y retención", async () => {
  const folder = mkdtempSync(join(tmpdir(), "studiumflow-storage-"));
  const file = join(folder, "data.sqlite"),
    backups = join(folder, "backups");
  const db = new DatabaseSync(file);
  try {
    db.exec(
      "PRAGMA journal_mode=WAL; CREATE TABLE notes(id INTEGER PRIMARY KEY, text TEXT)",
    );
    db.prepare("INSERT INTO notes(text) VALUES (?)").run(
      "Mis apuntes de estudio. ".repeat(4000),
    );
    const first = await storage.backupDatabase(file, backups, { keep: 2 });
    const second = await storage.backupDatabase(file, backups, { keep: 2 });
    assert.equal(first, second);
    const original = gunzipSync(readFileSync(first));
    assert.ok(statSync(first).size < original.length / 4);
    const restored = join(folder, "restored.sqlite");
    await storage.importDatabase(first, restored);
    const copy = new DatabaseSync(restored);
    assert.equal(copy.prepare("SELECT COUNT(*) AS n FROM notes").get().n, 1);
    copy.close();
    writeFileSync(join(backups, "manual.sqlite"), "copia anterior del usuario");
    for (let i = 0; i < 4; i++) {
      db.prepare("INSERT INTO notes(text) VALUES (?)").run("Nueva nota " + i);
      await storage.backupDatabase(file, backups, { keep: 2 });
    }
    assert.equal(
      readdirSync(backups).filter((n) => n.endsWith(".gz")).length,
      2,
    );
    assert.equal(
      readFileSync(join(backups, "manual.sqlite"), "utf8"),
      "copia anterior del usuario",
    );
    const remaining = readdirSync(backups).find((n) => n.endsWith(".gz"));
    assert.ok(remaining);
    db.prepare("INSERT INTO notes(text) VALUES (?)").run(
      "Comprobar presupuesto",
    );
    await storage.backupDatabase(file, backups, { keep: 5, maxBytes: 1 });
    assert.equal(
      readdirSync(backups).filter((name) => name.endsWith(".gz")).length,
      1,
    );
  } finally {
    db.close();
    rmSync(folder, { recursive: true, force: true });
  }
});
test("Temporizador: una escritura por transición y recuperación exacta del tiempo", () => {
  let writes = 0,
    stored;
  const storage = createTimerStorage(
    {
      setItem: (_key, value) => {
        writes++;
        stored = value;
      },
    },
    "timer",
  );
  const engine = new Pomodoro();
  engine.start(2, 0);
  storage.save(engine.config, engine.snapshot());
  for (let second = 1; second <= 60; second++) {
    engine.tick(second * 1000);
    storage.save(engine.config, engine.snapshot());
  }
  assert.equal(writes, 1);
  const saved = JSON.parse(stored),
    restored = new Pomodoro(saved.config, saved.timer);
  restored.tick(60000);
  assert.equal(restored.remaining, engine.remaining);
  engine.pause(60000);
  storage.save(engine.config, engine.snapshot());
  assert.equal(writes, 2);
  engine.start(2, 120000);
  storage.save(engine.config, engine.snapshot());
  assert.equal(writes, 3);
});
