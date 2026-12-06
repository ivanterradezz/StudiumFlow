import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";

test("Migración: conserva las asignaturas, tareas y sesiones de la versión anterior", async () => {
  const dir = mkdtempSync(join(tmpdir(), "estudio-migration-")),
    path = join(dir, "legacy.sqlite");
  const legacy = new DatabaseSync(path);
  legacy.exec(`CREATE TABLE subjects(id INTEGER PRIMARY KEY,name TEXT NOT NULL,color TEXT NOT NULL);
    CREATE TABLE tasks(id INTEGER PRIMARY KEY,title TEXT NOT NULL,subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,due TEXT NOT NULL,priority TEXT NOT NULL,done INTEGER NOT NULL DEFAULT 0,notes TEXT NOT NULL DEFAULT '');
    CREATE TABLE sessions(id INTEGER PRIMARY KEY,subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,minutes INTEGER NOT NULL,completed_at TEXT NOT NULL);
    CREATE TABLE settings(key TEXT PRIMARY KEY,value TEXT NOT NULL);
    INSERT INTO subjects VALUES(5,'Valenciano','#7962df');
    INSERT INTO tasks VALUES(8,'Estudiar literatura',5,'2026-12-10','Alta',1,'Mis notas');
    INSERT INTO sessions VALUES(4,5,25,'2026-12-04T10:00:00.000Z');
    INSERT INTO settings VALUES('initialized','true');`);
  legacy.close();
  const child = spawn(process.execPath, ["server.js"], {
    env: { ...process.env, PORT: "0", DB_PATH: path },
    stdio: ["ignore", "pipe", "pipe"],
  });
  try {
    const base = await new Promise((resolve, reject) => {
      let output = "";
      const timeout = setTimeout(() => reject(new Error("No inició")), 10000);
      child.once("error", (e) => {
        clearTimeout(timeout);
        reject(e);
      });
      child.stdout.on("data", (data) => {
        output += data;
        const match = output.match(/http:\/\/127\.0\.0\.1:\d+/);
        if (match) {
          clearTimeout(timeout);
          resolve(match[0]);
        }
      });
    });
    const state = await (await fetch(base + "/api/state")).json();
    assert.equal(state.subjects[0].id, 5);
    assert.equal(state.subjects[0].active, 1);
    assert.equal(state.tasks[0].id, 8);
    assert.equal(state.tasks[0].notes, "Mis notas");
    assert.equal(state.tasks[0].done, 1);
    assert.equal(state.sessions[0].id, 4);
    assert.equal(state.sessions[0].minutes, 25);
    assert.equal(state.settings.onboarded, false);
    assert.deepEqual(state.blocks, []);
  } finally {
    if (child.exitCode === null) {
      const exited = once(child, "exit");
      child.kill();
      await exited;
    }
    rmSync(dir, { recursive: true, force: true });
  }
});
