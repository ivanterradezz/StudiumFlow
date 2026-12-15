import path from "node:path";
import storage from "./desktop/storage.cjs";
import { prepareUpdate } from "./update.mjs";

const root = process.env.STUDIUM_ROOT;
process.env.DB_PATH = path.join(root, "data", "estudio.sqlite");
const backup = () =>
  storage.backupDatabase(process.env.DB_PATH, path.join(root, "backups"));
await backup();
const { server } = await import("./server.js");
const controller = new AbortController();
let pending;
const timer = setTimeout(() => {
  pending = prepareUpdate(controller.signal).catch((error) => {
    if (!controller.signal.aborted) console.error(error);
  });
}, 10000);
if (process.env.PORT === "0") clearTimeout(timer);
process.stdin.on("end", () => {
  clearTimeout(timer);
  controller.abort();
  server.close(async () => {
    const install = await pending;
    if (install) {
      await backup();
      install();
    }
  });
});
process.stdin.resume();
