import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
export function openDatabase(dbPath) {
  mkdirSync(dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec(`PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;
CREATE TABLE IF NOT EXISTS subjects (id INTEGER PRIMARY KEY, name TEXT NOT NULL, color TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS tasks (id INTEGER PRIMARY KEY, title TEXT NOT NULL, subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE, due TEXT NOT NULL, priority TEXT NOT NULL, done INTEGER NOT NULL DEFAULT 0, notes TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS sessions (id INTEGER PRIMARY KEY, subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE, minutes INTEGER NOT NULL, completed_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS study_blocks (id INTEGER PRIMARY KEY, subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE, title TEXT NOT NULL DEFAULT '', day TEXT NOT NULL, start TEXT NOT NULL, end TEXT NOT NULL, notes TEXT NOT NULL DEFAULT '');`);
  if (
    !db
      .prepare("PRAGMA table_info(subjects)")
      .all()
      .some((c) => c.name === "active")
  )
    db.exec(
      "ALTER TABLE subjects ADD COLUMN active INTEGER NOT NULL DEFAULT 1",
    );
  if (
    !db
      .prepare("PRAGMA table_info(sessions)")
      .all()
      .some((c) => c.name === "client_id")
  )
    db.exec("ALTER TABLE sessions ADD COLUMN client_id TEXT");
  db.exec(
    "CREATE UNIQUE INDEX IF NOT EXISTS sessions_client_id ON sessions(client_id) WHERE client_id IS NOT NULL",
  );
  const defaultPomodoro = {
    focus: 25,
    short: 5,
    long: 15,
    cycles: 4,
    autoBreak: true,
    autoFocus: false,
    sound: true,
  };
  const getSettings = () => ({
    onboarded:
      db.prepare("SELECT value FROM settings WHERE key='onboarded'").get()
        ?.value === "true",
    pomodoro: {
      ...defaultPomodoro,
      ...JSON.parse(
        db.prepare("SELECT value FROM settings WHERE key='pomodoro'").get()
          ?.value || "{}",
      ),
    },
  });
  if (!db.prepare("SELECT 1 FROM settings WHERE key='initialized'").get()) {
    db.exec("BEGIN");
    try {
      db.prepare("INSERT INTO settings VALUES ('initialized','true')").run();
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }

  db.exec(`PRAGMA journal_size_limit=1048576; PRAGMA wal_autocheckpoint=256; PRAGMA optimize;
CREATE INDEX IF NOT EXISTS tasks_subject_due ON tasks(subject_id,due);
CREATE INDEX IF NOT EXISTS blocks_day_start ON study_blocks(day,start);
CREATE INDEX IF NOT EXISTS sessions_completed ON sessions(completed_at);`);
  return { db, getSettings, defaultPomodoro };
}
