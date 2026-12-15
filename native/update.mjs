import { createHash } from "node:crypto";
import { readFile, writeFile, mkdtemp, rm } from "node:fs/promises";
import { spawn, execFile } from "node:child_process";
import { promisify } from "node:util";
import path from "node:path";

const repo = "ivanterradezz/StudiumFlow";
const powershell = path.join(
  process.env.SystemRoot || "C:\\Windows",
  "System32/WindowsPowerShell/v1.0/powershell.exe",
);
const flags = ["-NoProfile", "-NonInteractive", "-Command"];
const limit = 150 * 1024 * 1024;

export function selectUpdate(release, current) {
  const match = /^v(\d+\.\d+\.\d+)$/.exec(release.tag_name);
  if (
    !match ||
    release.draft ||
    release.prerelease ||
    !["lite", "portable"].includes(current.edition)
  )
    return;
  const previous = current.version.split(".").map(Number);
  const delta = match[1]
    .split(".")
    .map((v, i) => Number(v) - previous[i])
    .find((n) => n !== 0);
  if (!(delta > 0)) return;
  const name = "StudiumFlow-" + current.edition + "-x64.zip";
  const asset = release.assets.find((a) => a.name === name);
  if (
    !asset ||
    !/^sha256:[a-f0-9]{64}$/.test(asset.digest) ||
    !(asset.size > 0 && asset.size <= limit)
  )
    return;
  return {
    version: match[1],
    url:
      "https://github.com/" +
      repo +
      "/releases/download/" +
      release.tag_name +
      "/" +
      name,
    digest: asset.digest,
    size: asset.size,
  };
}

export async function download(response, asset, file) {
  if (!response.ok) throw Error("Descarga fallida");
  const chunks = [];
  let size = 0;
  const hash = createHash("sha256");
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > asset.size) throw Error("Tamaño incorrecto");
    hash.update(chunk);
    chunks.push(chunk);
  }
  if (size !== asset.size || "sha256:" + hash.digest("hex") !== asset.digest)
    throw Error("SHA-256 incorrecto");
  await writeFile(file, Buffer.concat(chunks), { flag: "wx" });
}

export async function prepareUpdate(signal) {
  const dir = import.meta.dirname;
  const current = JSON.parse(
    await readFile(path.join(dir, "package.json"), "utf8"),
  );
  const request = (url, ms) =>
    fetch(url, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(ms)]),
      headers: { "User-Agent": "StudiumFlow" },
    });
  const response = await request(
    "https://api.github.com/repos/" + repo + "/releases/latest",
    15000,
  );
  if (response.status === 404) return;
  if (!response.ok) throw Error("GitHub HTTP " + response.status);
  const asset = selectUpdate(await response.json(), current);
  if (!asset) return;
  const stage = await mkdtemp(path.join(dir, ".update-"));
  const env = {
    ...process.env,
    SF_STAGE: stage,
    SF_DIR: dir,
    SF_PID: String(process.ppid),
    SF_NODE: String(process.pid),
  };
  try {
    await download(
      await request(asset.url, 120000),
      asset,
      path.join(stage, "update.zip"),
    );
    await promisify(execFile)(
      powershell,
      [
        ...flags,
        "Add-Type -AssemblyName System.IO.Compression.FileSystem; [IO.Compression.ZipFile]::ExtractToDirectory((Join-Path $env:SF_STAGE 'update.zip'), (Join-Path $env:SF_STAGE 'new'))",
      ],
      { env, windowsHide: true, timeout: 60000 },
    );
    const next = JSON.parse(
      await readFile(path.join(stage, "new/package.json"), "utf8"),
    );
    if (next.version !== asset.version || next.edition !== current.edition)
      throw Error("Paquete incompatible");
    const script = await readFile(path.join(dir, "install.ps1"), "utf8");
    return () => {
      const child = spawn(powershell, [...flags, script], {
        cwd: stage,
        env,
        detached: true,
        windowsHide: true,
        stdio: "ignore",
      });
      child.on("error", console.error);
      child.unref();
    };
  } catch (error) {
    await rm(stage, { recursive: true, force: true });
    throw error;
  }
}
