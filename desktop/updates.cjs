const { autoUpdater } = require("electron-updater");
module.exports.createUpdates = function ({
  app,
  window,
  dialog,
  backupData,
  closeServer,
}) {
  let checking = false;
  function configureUpdates() {
    autoUpdater.autoDownload = false;
    autoUpdater.autoInstallOnAppQuit = false;
    autoUpdater.on("update-available", async (info) => {
      const result = await dialog.showMessageBox(window, {
        type: "info",
        title: "Nueva versión",
        message: `StudiumFlow ${info.version} está disponible`,
        detail:
          "Puedes descargarla ahora e instalarla cuando termines de estudiar.",
        buttons: ["Descargar", "Más tarde"],
        defaultId: 0,
        cancelId: 1,
      });
      if (result.response === 0)
        autoUpdater.downloadUpdate().catch(showUpdateError);
    });
    autoUpdater.on("update-downloaded", async () => {
      const result = await dialog.showMessageBox(window, {
        type: "info",
        title: "Actualización lista",
        message: "La nueva versión está lista para instalarse.",
        detail:
          "Se hará una copia de seguridad de tus datos y se reiniciará la aplicación.",
        buttons: ["Instalar y reiniciar", "Más tarde"],
        defaultId: 1,
        cancelId: 1,
      });
      if (result.response === 0) {
        try {
          await backupData();
          closeServer(() => autoUpdater.quitAndInstall());
        } catch (e) {
          dialog.showErrorBox(
            "No se pudo preparar la actualización",
            e.message,
          );
        }
      }
    });
    autoUpdater.on("error", showUpdateError);
  }
  function showUpdateError(error) {
    if (checking)
      dialog.showMessageBox(window, {
        type: "info",
        title: "Actualizaciones",
        message: "No se pudo comprobar o descargar la actualización.",
        detail:
          "Puede que aún no haya ninguna versión publicada en GitHub.\n" +
          error.message,
      });
    checking = false;
  }
  async function checkUpdates(manual = false) {
    if (!app.isPackaged) {
      if (manual)
        dialog.showMessageBox(window, {
          message:
            "Las actualizaciones se comprueban en la aplicación instalada.",
        });
      return;
    }
    checking = manual;
    try {
      const result = await autoUpdater.checkForUpdates();
      if (manual && result?.updateInfo.version === app.getVersion())
        dialog.showMessageBox(window, {
          message: "Ya tienes la última versión de StudiumFlow.",
        });
    } catch (e) {
      showUpdateError(e);
    }
  }

  configureUpdates();
  return { checkUpdates };
};
