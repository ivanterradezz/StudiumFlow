const { app, BrowserWindow, Menu, dialog, shell } = require('electron');
const { autoUpdater } = require('electron-updater');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

app.setName('StudiumFlow');
if(process.env.STUDIUMFLOW_SMOKE_TEST==='1'&&process.env.SMOKE_DATA_ROOT)app.setPath('userData',process.env.SMOKE_DATA_ROOT);
let window, server, quitting = false, checking = false;
const lock = app.requestSingleInstanceLock();
if (!lock) app.quit();
app.on('second-instance', () => { if (window) { if (window.isMinimized()) window.restore(); window.focus(); } });
const dataFile = () => path.join(app.getPath('userData'), 'data', 'estudio.sqlite');
async function snapshot(source, destination) {
  const { DatabaseSync, backup } = require('node:sqlite');
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  const database = new DatabaseSync(source, { readOnly: true });
  try { await backup(database, destination); } finally { database.close(); }
}
async function importInitialData() {
  if(process.env.STUDIUMFLOW_SMOKE_TEST==='1')return;
  if (fs.existsSync(dataFile())) return;
  const legacy = path.join(__dirname, '..', 'data', 'estudio.sqlite');
  if (fs.existsSync(legacy)) { await snapshot(legacy, dataFile()); return; }
  const choice = await dialog.showMessageBox({ type:'question', title:'Bienvenido a StudiumFlow', message:'¿Quieres recuperar tus datos de la versión web?', detail:'Puedes seleccionar el archivo data/estudio.sqlite de tu proyecto anterior o empezar con un espacio nuevo.', buttons:['Empezar de cero','Seleccionar mi base de datos'], defaultId:0, cancelId:0 });
  if (choice.response === 1) {
    const picked = await dialog.showOpenDialog({title:'Selecciona tu base de datos de Estudio',properties:['openFile'],filters:[{name:'Base de datos SQLite',extensions:['sqlite','db']}]});
    if (!picked.canceled) await snapshot(picked.filePaths[0], dataFile());
  }
}
async function backupData() {
  if (!fs.existsSync(dataFile())) return;
  const folder = path.join(app.getPath('userData'), 'backups');
  const name = new Date().toISOString().replace(/[:.]/g,'-') + '.sqlite';
  await snapshot(dataFile(), path.join(folder,name));
  const copies = fs.readdirSync(folder).filter(n=>n.endsWith('.sqlite')).sort().reverse();
  for (const old of copies.slice(5)) fs.unlinkSync(path.join(folder,old));
}
function configureUpdates() {
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = false;
  autoUpdater.on('update-available', async info => {
    const result = await dialog.showMessageBox(window,{type:'info',title:'Nueva versión',message:`StudiumFlow ${info.version} está disponible`,detail:'Puedes descargarla ahora e instalarla cuando termines de estudiar.',buttons:['Descargar','Más tarde'],defaultId:0,cancelId:1});
    if(result.response===0)autoUpdater.downloadUpdate().catch(showUpdateError);
  });
  autoUpdater.on('update-downloaded', async () => {
    const result = await dialog.showMessageBox(window,{type:'info',title:'Actualización lista',message:'La nueva versión está lista para instalarse.',detail:'Se hará una copia de seguridad de tus datos y se reiniciará la aplicación.',buttons:['Instalar y reiniciar','Más tarde'],defaultId:1,cancelId:1});
    if(result.response===0){try{await backupData();quitting=true;server?.close(()=>autoUpdater.quitAndInstall());}catch(e){dialog.showErrorBox('No se pudo preparar la actualización',e.message);}}
  });
  autoUpdater.on('error',showUpdateError);
}
function showUpdateError(error){ if(checking)dialog.showMessageBox(window,{type:'info',title:'Actualizaciones',message:'No se pudo comprobar o descargar la actualización.',detail:'Puede que aún no haya ninguna versión publicada en GitHub.\n'+error.message}); checking=false; }
async function checkUpdates(manual=false){
  if(!app.isPackaged){if(manual)dialog.showMessageBox(window,{message:'Las actualizaciones se comprueban en la aplicación instalada.'});return;}
  checking=manual;
  try{const result=await autoUpdater.checkForUpdates();if(manual&&result?.updateInfo.version===app.getVersion())dialog.showMessageBox(window,{message:'Ya tienes la última versión de StudiumFlow.'});}catch(e){showUpdateError(e);}
}
async function start() {
  await importInitialData();
  await backupData();
  process.env.DB_PATH = dataFile(); process.env.PORT = '32417';
  ({ server } = await import(pathToFileURL(path.join(__dirname,'..','server.js')).href));
  if(!server.listening)await new Promise((resolve,reject)=>{server.once('listening',resolve);server.once('error',reject);});
  const url=`http://127.0.0.1:${server.address().port}`;
  window=new BrowserWindow({width:1320,height:900,minWidth:390,minHeight:600,title:'StudiumFlow',backgroundColor:'#f6f7fb',show:false,webPreferences:{nodeIntegration:false,contextIsolation:true,sandbox:true}});
  window.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  window.webContents.on('will-navigate',(event,target)=>{if(new URL(target).origin!==url)event.preventDefault();});
  window.webContents.session.setPermissionRequestHandler((_contents,_permission,callback)=>callback(false));
  window.once('ready-to-show',()=>window.show());
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    {label:'StudiumFlow',submenu:[{label:'Buscar actualizaciones',click:()=>checkUpdates(true)},{label:'Abrir carpeta de datos',click:()=>shell.openPath(app.getPath('userData'))},{label:'Crear copia de seguridad',click:async()=>{try{await backupData();await shell.openPath(path.join(app.getPath('userData'),'backups'));}catch(e){dialog.showErrorBox('Copia de seguridad',e.message);}}},{type:'separator'},{label:'Salir',role:'quit'}]},
    {label:'Editar',submenu:[{role:'undo'},{role:'redo'},{type:'separator'},{role:'cut'},{role:'copy'},{role:'paste'},{role:'selectAll'}]},
    {label:'Ver',submenu:[{role:'reload'},{role:'resetZoom'},{role:'zoomIn'},{role:'zoomOut'},{role:'togglefullscreen'}]},
    {label:'Ayuda',submenu:[{label:'Acerca de StudiumFlow',click:()=>dialog.showMessageBox(window,{title:'StudiumFlow',message:`StudiumFlow ${app.getVersion()}`,detail:'Tu espacio para organizar el estudio.'})}]}
  ]));
  configureUpdates();await window.loadURL(url);setTimeout(()=>checkUpdates(),15000);
  if(process.env.STUDIUMFLOW_SMOKE_TEST==='1'){console.log('STUDIUMFLOW_DESKTOP_READY');setTimeout(()=>app.quit(),1500);}
}
app.on('window-all-closed',()=>app.quit());
app.on('before-quit',()=>{if(!quitting){quitting=true;server?.close();}});
if(lock)app.whenReady().then(start).catch(error=>{dialog.showErrorBox('No se pudo iniciar StudiumFlow',error.stack||error.message);app.quit();});

