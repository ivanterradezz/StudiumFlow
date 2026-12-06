const { app, BrowserWindow, Menu, dialog, shell } = require("electron");
const { createUpdates } = require("./updates.cjs");
const { snapshot, backupDatabase, importDatabase } = require("./storage.cjs");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

app.setName("StudiumFlow");
app.commandLine.appendSwitch("disk-cache-size", String(32 * 1024 * 1024));
app.commandLine.appendSwitch("media-cache-size", String(16 * 1024 * 1024));
let checkUpdates = () => {};
if (process.env.STUDIUMFLOW_SMOKE_TEST === "1" && process.env.SMOKE_DATA_ROOT)
  app.setPath("userData", process.env.SMOKE_DATA_ROOT);
let window,
  server,
  quitting = false;
const lock = app.requestSingleInstanceLock();
if (!lock) app.quit();
app.on("second-instance", () => {
  if (window) {
    if (window.isMinimized()) window.restore();
    window.focus();
  }
});
const dataFile = () =>
  path.join(app.getPath("userData"), "data", "estudio.sqlite");
async function importInitialData() {
  if (process.env.STUDIUMFLOW_SMOKE_TEST === "1") return;
  if (fs.existsSync(dataFile())) return;
  const legacy = path.join(__dirname, "..", "data", "estudio.sqlite");
  if (fs.existsSync(legacy)) {
    await snapshot(legacy, dataFile());
    return;
  }
  const choice = await dialog.showMessageBox({
    type: "question",
    title: "Bienvenido a StudiumFlow",
    message: "¿Quieres recuperar tus datos de la versión web?",
    detail:
      "Puedes seleccionar el archivo data/estudio.sqlite de tu proyecto anterior o empezar con un espacio nuevo.",
    buttons: ["Empezar de cero", "Seleccionar mi base de datos"],
    defaultId: 0,
    cancelId: 0,
  });
  if (choice.response === 1) {
    const picked = await dialog.showOpenDialog({
      title: "Selecciona tu base de datos de Estudio",
      properties: ["openFile"],
      filters: [
        {
          name: "Base de datos o copia de seguridad",
          extensions: ["sqlite", "db", "gz"],
        },
      ],
    });
    if (!picked.canceled) await importDatabase(picked.filePaths[0], dataFile());
  }
}
let pendingBackup;
function backupData() {
  // Menu actions and updates share one snapshot instead of racing on the same files.
  if (!pendingBackup) {
    pendingBackup = backupDatabase(
      dataFile(),
      path.join(app.getPath("userData"), "backups"),
    ).finally(() => {
      pendingBackup = undefined;
    });
  }
  return pendingBackup;
}
async function start() {
  await importInitialData();
  await backupData();
  process.env.DB_PATH = dataFile();
  process.env.PORT = "32417";
  ({ server } = await import(
    pathToFileURL(path.join(__dirname, "..", "server.js")).href
  ));
  if (!server.listening)
    await new Promise((resolve, reject) => {
      server.once("listening", resolve);
      server.once("error", reject);
    });
  const url = `http://127.0.0.1:${server.address().port}`;
  window = new BrowserWindow({
    width: 1320,
    height: 900,
    minWidth: 390,
    minHeight: 600,
    title: "StudiumFlow",
    backgroundColor: "#f6f7fb",
    show: false,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
  });
  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  window.webContents.on("will-navigate", (event, target) => {
    if (new URL(target).origin !== url) event.preventDefault();
  });
  window.webContents.session.setPermissionRequestHandler(
    (_contents, _permission, callback) => callback(false),
  );
  window.once("ready-to-show", () => window.show());
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      {
        label: "StudiumFlow",
        submenu: [
          { label: "Buscar actualizaciones", click: () => checkUpdates(true) },
          {
            label: "Abrir carpeta de datos",
            click: () => shell.openPath(app.getPath("userData")),
          },
          {
            label: "Crear copia de seguridad",
            click: async () => {
              try {
                await backupData();
                await shell.openPath(
                  path.join(app.getPath("userData"), "backups"),
                );
              } catch (e) {
                dialog.showErrorBox("Copia de seguridad", e.message);
              }
            },
          },
          { type: "separator" },
          { label: "Salir", role: "quit" },
        ],
      },
      {
        label: "Editar",
        submenu: [
          { role: "undo" },
          { role: "redo" },
          { type: "separator" },
          { role: "cut" },
          { role: "copy" },
          { role: "paste" },
          { role: "selectAll" },
        ],
      },
      {
        label: "Ver",
        submenu: [
          { role: "reload" },
          { role: "resetZoom" },
          { role: "zoomIn" },
          { role: "zoomOut" },
          { role: "togglefullscreen" },
        ],
      },
      {
        label: "Ayuda",
        submenu: [
          {
            label: "Acerca de StudiumFlow",
            click: () =>
              dialog.showMessageBox(window, {
                title: "StudiumFlow",
                message: `StudiumFlow ${app.getVersion()}`,
                detail: "Tu espacio para organizar el estudio.",
              }),
          },
        ],
      },
    ]),
  );
  ({ checkUpdates } = createUpdates({
    app,
    window,
    dialog,
    backupData,
    closeServer: (done) => {
      quitting = true;
      if (server) server.close(done);
      else done();
    },
  }));
  await window.loadURL(url);
  setTimeout(() => checkUpdates(), 15000);
  if (process.env.STUDIUMFLOW_SMOKE_TEST === "1") {
    console.log("STUDIUMFLOW_DESKTOP_READY");
    setTimeout(() => app.quit(), 1500);
  }
}
app.on("window-all-closed", () => app.quit());
app.on("before-quit", () => {
  if (!quitting) {
    quitting = true;
    server?.close();
  }
});
if (lock)
  app
    .whenReady()
    .then(start)
    .catch((error) => {
      dialog.showErrorBox(
        "No se pudo iniciar StudiumFlow",
        error.stack || error.message,
      );
      app.quit();
    });
