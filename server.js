import http from "node:http";
import { createHash } from "node:crypto";
import { openDatabase } from "./backend/database.js";
import { readFileSync } from "node:fs";
import { dirname, extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const dbPath = process.env.DB_PATH || resolve(root, "data/estudio.sqlite");
const { db, getSettings, defaultPomodoro } = openDatabase(dbPath);
const colors = /^#[\da-f]{6}$/i;
const dateValid = (value) =>
  typeof value === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  !Number.isNaN(Date.parse(value)) &&
  new Date(value).toISOString().slice(0, 10) === value;
const fail = (message, status = 400) =>
  Object.assign(new Error(message), { status });
const positiveInt = (value) => Number.isSafeInteger(value) && value > 0;
const subjectExists = (id) =>
  positiveInt(id) && prepare("SELECT id FROM subjects WHERE id=?").get(id);
const body = async (req) => {
  let content = "";
  for await (const chunk of req) {
    content += chunk;
    if (Buffer.byteLength(content) > 32768)
      throw fail("Solicitud demasiado grande", 413);
  }
  let parsed;
  try {
    parsed = JSON.parse(content);
  } catch {
    throw fail("JSON no válido");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
    throw fail("Se esperaba un objeto");
  return parsed;
};
const timeValid = (value) =>
  typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
const transaction = (action) => {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = action();
    db.exec("COMMIT");
    return result;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
};
function state() {
  return {
    subjects: prepare("SELECT * FROM subjects ORDER BY id").all(),
    tasks: prepare("SELECT * FROM tasks ORDER BY due,id").all(),
    sessions: prepare(
      "SELECT * FROM sessions ORDER BY completed_at DESC",
    ).all(),
    blocks: prepare("SELECT * FROM study_blocks ORDER BY day,start,id").all(),
    settings: getSettings(),
  };
}
// Reuse prepared statements across requests instead of recompiling SQL on every operation.
const statements = new Map();
const prepare = (sql) => {
  if (!statements.has(sql)) statements.set(sql, db.prepare(sql));
  return statements.get(sql);
};
export const server = http.createServer(async (req, res) => {
  const json = (data, status = 200) => {
    res.writeHead(status, {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    });
    res.end(JSON.stringify(data));
  };
  try {
    if (
      req.headers.origin &&
      req.headers.origin !== `http://${req.headers.host}`
    )
      throw fail("Origen no permitido", 403);
    const url = new URL(req.url, "http://localhost");
    const path = url.pathname;
    if (path.startsWith("/api/")) {
      if (req.method === "GET" && path === "/api/state") return json(state());
      if (path === "/api/subject-selection" && req.method === "PUT") {
        const { subjects } = await body(req);
        if (
          !Array.isArray(subjects) ||
          !subjects.length ||
          subjects.length > 150
        )
          throw fail("Elige al menos una asignatura (máximo 150)");
        const ids = new Set(),
          names = new Set();
        for (const s of subjects) {
          if (!s || typeof s !== "object") throw fail("Asignatura no válida");
          if (s.id !== undefined) {
            if (!subjectExists(s.id) || ids.has(s.id))
              throw fail("Asignatura no válida o duplicada");
            ids.add(s.id);
          } else {
            if (
              typeof s.name !== "string" ||
              !s.name.trim() ||
              s.name.trim().length > 60 ||
              !colors.test(s.color)
            )
              throw fail("Revisa la asignatura personalizada");
            const name = s.name.trim().toLocaleLowerCase("es");
            if (names.has(name)) throw fail("Hay asignaturas duplicadas");
            names.add(name);
          }
        }
        transaction(() => {
          db.exec("UPDATE subjects SET active=0");
          for (const s of subjects) {
            if (s.id !== undefined)
              prepare("UPDATE subjects SET active=1 WHERE id=?").run(s.id);
            else {
              const match = prepare(
                "SELECT id FROM subjects WHERE lower(name)=lower(?)",
              ).get(s.name.trim());
              if (match)
                prepare("UPDATE subjects SET active=1 WHERE id=?").run(
                  match.id,
                );
              else
                prepare(
                  "INSERT INTO subjects(name,color,active) VALUES (?,?,1)",
                ).run(s.name.trim(), s.color);
            }
          }
          prepare(
            "INSERT INTO settings(key,value) VALUES ('onboarded','true') ON CONFLICT(key) DO UPDATE SET value=excluded.value",
          ).run();
        });
        return json({ ok: true });
      }
      if (path === "/api/settings" && req.method === "PUT") {
        const { pomodoro: p } = await body(req);
        if (
          !p ||
          !Number.isInteger(p.focus) ||
          p.focus < 1 ||
          p.focus > 180 ||
          !Number.isInteger(p.short) ||
          p.short < 1 ||
          p.short > 60 ||
          !Number.isInteger(p.long) ||
          p.long < 1 ||
          p.long > 120 ||
          !Number.isInteger(p.cycles) ||
          p.cycles < 1 ||
          p.cycles > 12 ||
          !["autoBreak", "autoFocus", "sound"].every(
            (k) => typeof p[k] === "boolean",
          )
        )
          throw fail("Revisa los tiempos y las rondas del Pomodoro");
        const clean = Object.fromEntries(
          Object.keys(defaultPomodoro).map((k) => [k, p[k]]),
        );
        prepare(
          "INSERT INTO settings(key,value) VALUES ('pomodoro',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
        ).run(JSON.stringify(clean));
        return json({ ok: true });
      }
      if (req.method === "POST" && path === "/api/subjects") {
        const data = await body(req);
        if (
          typeof data.name !== "string" ||
          !data.name.trim() ||
          data.name.trim().length > 60 ||
          !colors.test(data.color)
        )
          throw fail("Revisa el nombre y el color de la asignatura");
        const result = prepare(
          "INSERT INTO subjects(name,color) VALUES (?,?)",
        ).run(data.name.trim(), data.color);
        return json({ id: Number(result.lastInsertRowid) }, 201);
      }
      const subjectMatch = path.match(/^\/api\/subjects\/(\d+)$/);
      if (subjectMatch && req.method === "PUT") {
        const data = await body(req);
        if (
          typeof data.name !== "string" ||
          !data.name.trim() ||
          data.name.trim().length > 60 ||
          !colors.test(data.color)
        )
          throw fail("Revisa el nombre y el color");
        if (
          !prepare("UPDATE subjects SET name=?,color=? WHERE id=?").run(
            data.name.trim(),
            data.color,
            Number(subjectMatch[1]),
          ).changes
        )
          throw fail("Asignatura no encontrada", 404);
        return json({ ok: true });
      }
      const blockMatch = path.match(/^\/api\/blocks\/(\d+)$/);
      if (
        (path === "/api/blocks" && req.method === "POST") ||
        (blockMatch && req.method === "PUT")
      ) {
        const data = await body(req),
          weeks = blockMatch ? 1 : (data.repeat_weeks ?? 1);
        if (
          !subjectExists(data.subject_id) ||
          !dateValid(data.day) ||
          !timeValid(data.start) ||
          !timeValid(data.end) ||
          data.end <= data.start ||
          typeof data.title !== "string" ||
          data.title.length > 150 ||
          typeof data.notes !== "string" ||
          data.notes.length > 3000 ||
          !Number.isInteger(weeks) ||
          weeks < 1 ||
          weeks > 12
        )
          throw fail(
            "Revisa asignatura, fecha y horas; el final debe ser posterior al inicio",
          );
        const id = blockMatch ? Number(blockMatch[1]) : null;
        if (id && !prepare("SELECT id FROM study_blocks WHERE id=?").get(id))
          throw fail("Bloque no encontrado", 404);
        const result = transaction(() => {
          const ids = [];
          for (let week = 0; week < weeks; week++) {
            const date = new Date(data.day + "T12:00:00Z");
            date.setUTCDate(date.getUTCDate() + week * 7);
            const day = date.toISOString().slice(0, 10);
            if (
              prepare(
                "SELECT id FROM study_blocks WHERE day=? AND start<? AND end>? AND id!=?",
              ).get(day, data.end, data.start, id ?? -1)
            )
              throw fail(
                "Ya hay un bloque de estudio en esa franja. Elige otra hora.",
                409,
              );
            if (id) {
              prepare(
                "UPDATE study_blocks SET subject_id=?,title=?,day=?,start=?,end=?,notes=? WHERE id=?",
              ).run(
                data.subject_id,
                data.title.trim(),
                day,
                data.start,
                data.end,
                data.notes,
                id,
              );
              ids.push(id);
            } else
              ids.push(
                Number(
                  prepare(
                    "INSERT INTO study_blocks(subject_id,title,day,start,end,notes) VALUES (?,?,?,?,?,?)",
                  ).run(
                    data.subject_id,
                    data.title.trim(),
                    day,
                    data.start,
                    data.end,
                    data.notes,
                  ).lastInsertRowid,
                ),
              );
          }
          return ids;
        });
        return json({ ids: result }, id ? 200 : 201);
      }
      if (blockMatch && req.method === "DELETE") {
        if (
          !prepare("DELETE FROM study_blocks WHERE id=?").run(
            Number(blockMatch[1]),
          ).changes
        )
          throw fail("Bloque no encontrado", 404);
        return json({ ok: true });
      }
      if (subjectMatch && req.method === "DELETE") {
        const result = prepare("DELETE FROM subjects WHERE id=?").run(
          Number(subjectMatch[1]),
        );
        if (!result.changes) throw fail("Asignatura no encontrada", 404);
        return json({ ok: true });
      }
      const taskMatch = path.match(/^\/api\/tasks\/(\d+)$/);
      if (
        (path === "/api/tasks" && req.method === "POST") ||
        (taskMatch && req.method === "PUT")
      ) {
        const data = await body(req);
        if (
          typeof data.title !== "string" ||
          !data.title.trim() ||
          data.title.trim().length > 150 ||
          !subjectExists(data.subject_id) ||
          !dateValid(data.due) ||
          !["Alta", "Media", "Baja"].includes(data.priority) ||
          (data.notes !== undefined &&
            (typeof data.notes !== "string" || data.notes.length > 3000))
        )
          throw fail("Revisa los datos de la tarea");
        const values = [
          data.title.trim(),
          data.subject_id,
          data.due,
          data.priority,
          data.notes || "",
        ];
        if (taskMatch) {
          const result = prepare(
            "UPDATE tasks SET title=?,subject_id=?,due=?,priority=?,notes=? WHERE id=?",
          ).run(...values, Number(taskMatch[1]));
          if (!result.changes) throw fail("Tarea no encontrada", 404);
          return json({ ok: true });
        }
        const result = prepare(
          "INSERT INTO tasks(title,subject_id,due,priority,notes) VALUES (?,?,?,?,?)",
        ).run(...values);
        return json({ id: Number(result.lastInsertRowid) }, 201);
      }
      if (taskMatch && req.method === "PATCH") {
        const data = await body(req);
        if (typeof data.done !== "boolean") throw fail("Estado no válido");
        if (
          !prepare("UPDATE tasks SET done=? WHERE id=?").run(
            Number(data.done),
            Number(taskMatch[1]),
          ).changes
        )
          throw fail("Tarea no encontrada", 404);
        return json({ ok: true });
      }
      if (taskMatch && req.method === "DELETE") {
        if (
          !prepare("DELETE FROM tasks WHERE id=?").run(Number(taskMatch[1]))
            .changes
        )
          throw fail("Tarea no encontrada", 404);
        return json({ ok: true });
      }
      if (path === "/api/sessions" && req.method === "POST") {
        const data = await body(req);
        if (
          !subjectExists(data.subject_id) ||
          !positiveInt(data.minutes) ||
          data.minutes > 240
        )
          throw fail("Sesión no válida");
        if (
          data.client_id !== undefined &&
          (typeof data.client_id !== "string" ||
            !/^[a-zA-Z0-9-]{8,80}$/.test(data.client_id))
        )
          throw fail("Identificador de sesión no válido");
        const existing = data.client_id
          ? prepare("SELECT id FROM sessions WHERE client_id=?").get(
              data.client_id,
            )
          : null;
        if (existing) return json({ id: existing.id });
        const result = prepare(
          "INSERT INTO sessions(subject_id,minutes,completed_at,client_id) VALUES (?,?,?,?)",
        ).run(
          data.subject_id,
          data.minutes,
          new Date().toISOString(),
          data.client_id || null,
        );
        return json({ id: Number(result.lastInsertRowid) }, 201);
      }
      throw fail("Ruta no encontrada", 404);
    }
    if (!["GET", "HEAD"].includes(req.method))
      throw fail("Método no permitido", 405);
    const publicRoot = resolve(root, "dist");
    const file = resolve(
      publicRoot,
      "." + decodeURIComponent(path === "/" ? "/index.html" : path),
    );
    if (!file.startsWith(publicRoot + sep)) throw fail("Acceso denegado", 403);
    let content;
    try {
      content = readFileSync(file);
    } catch {
      throw fail("Archivo no encontrado", 404);
    }
    const type =
      {
        ".html": "text/html; charset=utf-8",
        ".css": "text/css; charset=utf-8",
        ".js": "text/javascript; charset=utf-8",
        ".svg": "image/svg+xml",
      }[extname(file)] || "application/octet-stream";
    const scriptHashes =
      extname(file) === ".html"
        ? [
            ...content
              .toString()
              .matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi),
          ]
            .filter((match) => !/\bsrc\s*=/i.test(match[1]))
            .map(
              (match) =>
                "'sha256-" +
                createHash("sha256").update(match[2]).digest("base64") +
                "'",
            )
            .join(" ")
        : "";
    res.writeHead(200, {
      "Content-Type": type,
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": `default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' ${scriptHashes}; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'`,
    });
    res.end(req.method === "HEAD" ? undefined : content);
  } catch (e) {
    if (!e.status) console.error(e);
    json(
      { error: e.status ? e.message : "No se pudo completar la operación" },
      e.status || 500,
    );
  }
});
server.listen(
  process.env.PORT === undefined ? 3210 : Number(process.env.PORT),
  "127.0.0.1",
  () =>
    console.log(`Estudio listo en http://127.0.0.1:${server.address().port}`),
);
server.on("close", () => {
  db.exec("PRAGMA optimize; PRAGMA wal_checkpoint(TRUNCATE)");
  db.close();
});
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () =>
    server.close(() => {
      process.exit(0);
    }),
  );
