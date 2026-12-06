const fs = require("node:fs");
const path = require("node:path");
const { createHash, randomUUID } = require("node:crypto");
const { pipeline } = require("node:stream/promises");
const { createGzip, createGunzip } = require("node:zlib");

async function snapshot(source, destination) {
  const { DatabaseSync, backup } = require("node:sqlite");
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  const database = new DatabaseSync(source, { readOnly: true });
  try {
    await backup(database, destination);
  } finally {
    database.close();
  }
}

/** SQLite snapshots include committed WAL data. Only managed gzip copies are rotated. */
async function backupDatabase(
  source,
  folder,
  { keep = 5, maxBytes = 50 * 1024 * 1024 } = {},
) {
  if (!fs.existsSync(source)) return null;
  fs.mkdirSync(folder, { recursive: true });
  const temporary = path.join(folder, `.snapshot-${randomUUID()}`);
  let compressed;
  try {
    await snapshot(source, temporary);
    const hash = createHash("sha256");
    for await (const chunk of fs.createReadStream(temporary))
      hash.update(chunk);
    const destination = path.join(folder, `${hash.digest("hex")}.sqlite.gz`);
    if (fs.existsSync(destination)) return destination;
    compressed = temporary + ".gz";
    await pipeline(
      fs.createReadStream(temporary),
      createGzip(),
      fs.createWriteStream(compressed, { flags: "wx" }),
    );
    fs.renameSync(compressed, destination);
    const copies = fs
      .readdirSync(folder)
      .filter((name) => /^[a-f0-9]{64}\.sqlite\.gz$/.test(name))
      .map((name) => ({
        file: path.join(folder, name),
        ...fs.statSync(path.join(folder, name)),
      }))
      .sort(
        (a, b) =>
          b.mtimeMs - a.mtimeMs ||
          (a.file === destination
            ? -1
            : b.file === destination
              ? 1
              : a.file.localeCompare(b.file)),
      );
    let bytes = 0;
    copies.forEach((copy, index) => {
      bytes += copy.size;
      // Always preserve the newest snapshot, including when a single copy exceeds the budget.
      if (copy.file !== destination && (index >= keep || bytes > maxBytes))
        fs.unlinkSync(copy.file);
    });
    return destination;
  } finally {
    for (const file of [temporary, compressed])
      if (file && fs.existsSync(file)) fs.unlinkSync(file);
  }
}

async function importDatabase(source, destination) {
  if (!source.endsWith(".gz")) return snapshot(source, destination);
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  const temporary = path.join(
    path.dirname(destination),
    `.restore-${randomUUID()}`,
  );
  try {
    await pipeline(
      fs.createReadStream(source),
      createGunzip(),
      fs.createWriteStream(temporary, { flags: "wx" }),
    );
    await snapshot(temporary, destination);
  } finally {
    if (fs.existsSync(temporary)) fs.unlinkSync(temporary);
  }
}
module.exports = { snapshot, backupDatabase, importDatabase };
