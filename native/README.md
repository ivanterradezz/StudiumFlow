# StudiumFlow para Windows x64 con Rust y WebView2

Abre StudiumFlow.exe dentro de release/lite (Node 24 en PATH) o release/portable (incluye Node). Conserva la carpeta completa. Ambas usan WebView2 de Windows. Cierra Electron antes de abrirlas. Usan el mismo puerto local 32417 y la base de escritorio %APPDATA%\StudiumFlow\data\estudio.sqlite. La base web del proyecto es independiente. El temporizador activo de Electron no se transfiere entre perfiles. Completa la ronda antes de cambiar.

El ejecutable Rust administra la ventana y el proceso del servidor. start.mjs crea la copia comprimida al iniciar y cierra el servidor al perder la conexión con el proceso padre. El perfil WebView2 y las copias ocupan espacio adicional. Esta edición experimental no incluye el menú, ni el asistente de importación de Electron.

## Compilación en PowerShell desde la raíz

Requiere Node 24, Rust estable x64, las herramientas de enlace de su plataforma y WebView2. Se probó con Rust GNU y binutils de MinGW en PATH. Los comandos de Electron se mantienen por separado.

    npm ci
    npm run build
    .\native\package.ps1
    .\native\package.ps1 -BundleNode

Cada empaquetado prueba la API con una base temporal. La variante portable descarga la licencia de la versión de Node utilizada. Para verificar también el montaje de React en una ventana oculta, tras empaquetar en la misma sesión de PowerShell usa el directorio temporal SMOKE_DATA_ROOT que prepara el script.

    (Start-Process release/lite/StudiumFlow.exe -ArgumentList '--ui-test' -WindowStyle Hidden -Wait -PassThru).ExitCode

El resultado esperado es 0.


## Actualizaciones

Lite y Portable consultan GitHub Releases diez segundos después de abrir. Descargan solo una versión estable superior de la misma edición, verifican el SHA-256 publicado por GitHub y aplican el cambio al cerrar. Se requiere una carpeta con permisos de escritura. Si falla la sustitución, se intenta restaurar la versión anterior. Los fallos dejan un registro en .update-*/error.log o en startup.log del perfil.

Para publicar, actualiza la versión de package.json y package-lock.json y sube una etiqueta vX.Y.Z coincidente. Windows installer compila y publica los ZIP y el instalador Electron. Un push normal solo genera artefactos. Las primeras ediciones sin actualizador necesitan una sustitución manual inicial.
