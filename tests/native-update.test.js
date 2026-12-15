import test from "node:test";
import assert from "node:assert/strict";
import { selectUpdate, download } from "../native/update.mjs";
const current = { version: "1.2.9", edition: "lite" };
const asset = {
  name: "StudiumFlow-lite-x64.zip",
  size: 3,
  digest: "sha256:" + "0".repeat(64),
};
const release = { tag_name: "v1.2.10", assets: [asset] };
test("Actualizaciones: respeta edición, versión estable y digest", () => {
  assert.equal(selectUpdate(release, current).version, "1.2.10");
  for (const change of [
    { tag_name: "v1.2.9" },
    { tag_name: "v1.1.12" },
    { prerelease: true },
    { assets: [{ ...asset, digest: null }] },
  ])
    assert.equal(selectUpdate({ ...release, ...change }, current), undefined);
  assert.equal(
    selectUpdate(release, { ...current, edition: "portable" }),
    undefined,
  );
});
test("Actualizaciones: rechaza descargas alteradas o truncadas", async () => {
  await assert.rejects(
    download(new Response("abc"), asset, "unused"),
    /SHA-256/,
  );
  await assert.rejects(
    download(new Response("ab"), asset, "unused"),
    /SHA-256/,
  );
});
