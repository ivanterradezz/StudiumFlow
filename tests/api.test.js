import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";

test("API: validación, tareas, asignaturas, sesiones y persistencia SQLite", async () => {
  const dir = mkdtempSync(join(tmpdir(), "estudio-test-"));
  let child, base;
  async function start() {
    child = spawn(process.execPath, ["server.js"], {
      env: { ...process.env, PORT: "0", DB_PATH: join(dir, "test.sqlite") },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let output = "";
    const url = await new Promise((resolve, reject) => {
      const timeout = setTimeout(
        () => reject(new Error("El servidor no inició")),
        10000,
      );
      child.once("error", (e) => {
        clearTimeout(timeout);
        reject(e);
      });
      child.stdout.on("data", (chunk) => {
        output += chunk;
        const match = output.match(/http:\/\/127\.0\.0\.1:\d+/);
        if (match) {
          clearTimeout(timeout);
          resolve(match[0]);
        }
      });
      child.once("exit", (code) => {
        clearTimeout(timeout);
        reject(new Error(`Servidor terminado: ${code}`));
      });
    });
    base = url;
  }
  async function stop() {
    if (child && child.exitCode === null) {
      const exited = once(child, "exit");
      child.kill();
      await exited;
    }
  }
  async function request(path, method = "GET", data) {
    return fetch(base + path, {
      method,
      headers: { "Content-Type": "application/json" },
      body: data ? JSON.stringify(data) : undefined,
    });
  }
  try {
    await start();
    assert.equal((await request("/")).status, 200);
    const fresh = await (await request("/api/state")).json();
    assert.equal(fresh.subjects.length, 0);
    assert.equal(fresh.settings.onboarded, false);
    assert.equal(
      (await request("/api/subject-selection", "PUT", { subjects: [] })).status,
      400,
    );
    assert.equal(
      (
        await request("/api/subject-selection", "PUT", {
          subjects: [
            { name: "Matemáticas", color: "#7962df" },
            { name: "Historia", color: "#e3a34a" },
            { name: "Biología", color: "#4b9b81" },
          ],
        })
      ).status,
      200,
    );
    const initial = await (await request("/api/state")).json();
    assert.equal(initial.subjects.length, 3);
    assert.equal(initial.settings.onboarded, true);
    assert.equal(
      (await request("/api/subjects", "POST", { name: "", color: "#ffffff" }))
        .status,
      400,
    );
    const created = await request("/api/subjects", "POST", {
      name: "Física de prueba",
      color: "#123abc",
    });
    assert.equal(created.status, 201);
    const subjectId = (await created.json()).id;
    const task = {
      title: "Prueba de persistencia",
      subject_id: subjectId,
      due: "2026-12-10",
      priority: "Alta",
      notes: "Apuntes",
    };
    assert.equal(
      (await request("/api/tasks", "POST", { ...task, due: "2026-02-31" }))
        .status,
      400,
    );
    assert.equal(
      (await request("/api/tasks", "POST", { ...task, subject_id: 999999 }))
        .status,
      400,
    );
    const taskId = (await (await request("/api/tasks", "POST", task)).json())
      .id;
    assert.equal(
      (
        await request(`/api/tasks/${taskId}`, "PUT", {
          ...task,
          title: "Tarea editada",
        })
      ).status,
      200,
    );
    assert.equal(
      (await request(`/api/tasks/${taskId}`, "PATCH", { done: true })).status,
      200,
    );
    assert.equal(
      (
        await request("/api/sessions", "POST", {
          subject_id: subjectId,
          minutes: 25,
        })
      ).status,
      201,
    );
    assert.equal(
      (
        await request("/api/sessions", "POST", {
          subject_id: subjectId,
          minutes: -1,
        })
      ).status,
      400,
    );
    await stop();
    await start();
    const saved = await (await request("/api/state")).json();
    assert.equal(
      saved.tasks.find((t) => t.id === taskId).title,
      "Tarea editada",
    );
    assert.equal(saved.tasks.find((t) => t.id === taskId).done, 1);
    assert.equal(saved.sessions[0].minutes, 25);
    assert.equal(saved.subjects.length, 4);
    // Desactivar no borra el trabajo; reactivar mantiene la misma identidad.
    assert.equal(
      (
        await request("/api/subject-selection", "PUT", {
          subjects: [{ id: initial.subjects[0].id }],
        })
      ).status,
      200,
    );
    let updated = await (await request("/api/state")).json();
    assert.equal(updated.subjects.find((s) => s.id === subjectId).active, 0);
    assert.ok(updated.tasks.some((t) => t.id === taskId));
    assert.equal(updated.sessions.length, 1);
    assert.equal(
      (
        await request("/api/subject-selection", "PUT", {
          subjects: [{ id: subjectId }, { id: initial.subjects[0].id }],
        })
      ).status,
      200,
    );
    const p = {
      focus: 40,
      short: 8,
      long: 20,
      cycles: 3,
      autoBreak: true,
      autoFocus: false,
      sound: false,
    };
    assert.equal(
      (await request("/api/settings", "PUT", { pomodoro: { ...p, cycles: 0 } }))
        .status,
      400,
    );
    assert.equal(
      (await request("/api/settings", "PUT", { pomodoro: p })).status,
      200,
    );
    const block = {
      subject_id: subjectId,
      title: "Repaso",
      day: "2026-12-10",
      start: "17:00",
      end: "18:00",
      notes: "Apuntes",
      repeat_weeks: 4,
    };
    assert.equal(
      (await request("/api/blocks", "POST", { ...block, end: "16:00" })).status,
      400,
    );
    assert.equal(
      (await request("/api/blocks", "POST", { ...block, start: "25:00" }))
        .status,
      400,
    );
    const scheduled = await request("/api/blocks", "POST", block);
    assert.equal(scheduled.status, 201);
    const blockIds = (await scheduled.json()).ids;
    assert.equal(blockIds.length, 4);
    assert.equal(
      (
        await request("/api/blocks", "POST", {
          ...block,
          start: "17:30",
          end: "19:00",
        })
      ).status,
      409,
    );
    // Un conflicto posterior revierte toda la serie, incluso las semanas anteriores libres.
    assert.equal(
      (
        await request("/api/blocks", "POST", {
          ...block,
          day: "2026-12-03",
          repeat_weeks: 2,
        })
      ).status,
      409,
    );
    updated = await (await request("/api/state")).json();
    assert.equal(updated.blocks.length, 4);
    assert.equal(
      (
        await request("/api/blocks/" + blockIds[0], "PUT", {
          ...block,
          day: "2026-12-11",
          start: "18:30",
          end: "19:45",
        })
      ).status,
      200,
    );
    assert.equal(
      (
        await request("/api/sessions", "POST", {
          subject_id: subjectId,
          minutes: 40,
          client_id: "pomodoro-retry-12345",
        })
      ).status,
      201,
    );
    assert.equal(
      (
        await request("/api/sessions", "POST", {
          subject_id: subjectId,
          minutes: 40,
          client_id: "pomodoro-retry-12345",
        })
      ).status,
      200,
    );
    await stop();
    await start();
    updated = await (await request("/api/state")).json();
    assert.deepEqual(updated.settings.pomodoro, p);
    assert.equal(updated.blocks.length, 4);
    assert.equal(
      updated.blocks.find((b) => b.id === blockIds[0]).start,
      "18:30",
    );
    assert.equal(updated.sessions.length, 2);
    assert.equal(
      (await request("/api/blocks/" + blockIds[0], "DELETE")).status,
      200,
    );
    const rejected = await fetch(base + "/api/subjects", {
      method: "POST",
      headers: {
        Origin: "https://example.com",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ name: "No", color: "#ffffff" }),
    });
    assert.equal(rejected.status, 403);
    assert.equal((await request(`/api/tasks/${taskId}`, "DELETE")).status, 200);
    assert.equal((await request(`/api/tasks/${taskId}`, "DELETE")).status, 404);
    const cascadeId = (await (await request("/api/tasks", "POST", task)).json())
      .id;
    assert.equal(
      (await request(`/api/subjects/${subjectId}`, "DELETE")).status,
      200,
    );
    const final = await (await request("/api/state")).json();
    assert.ok(!final.tasks.some((t) => t.id === cascadeId));
    assert.equal(final.sessions.length, 0);
    assert.equal(final.blocks.length, 0);
  } finally {
    await stop();
    rmSync(dir, { recursive: true, force: true });
  }
});
