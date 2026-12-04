# StudiumFlow — React + Astro

Organizador de estudio local con interfaz React, compilación estática Astro, backend Node.js y SQLite, y aplicación Windows Electron. Esta migración 1.2.0 está solo en local; no se ha subido a GitHub.

## Ejecutar

Instala Node.js 24 y ejecuta `npm ci` una vez.

- `npm start`: compila Astro y abre el servidor web en http://127.0.0.1:3210.
- `npm run dev`: inicia Astro con recarga de cambios y la API en el puerto local 3219. Usa la URL que imprime Astro.
- `npm run desktop`: compila la interfaz y abre la ventana Electron.
- `npm run build:win`: compila la interfaz y genera el instalador Windows en release/.
- `npm test`: compila y ejecuta las seis pruebas de API, migraciones, copias y Pomodoro.
- `npm run format` / `npm run format:check`: formato consistente del código.

## Arquitectura

- `src/pages/index.astro`: documento HTML y montaje de la aplicación React.
- `src/components/`: componentes de resumen, tareas, asignaturas, configuración, formularios, calendario y concentración.
- `src/hooks/useStudy.jsx`: carga y mutaciones de la API, avisos y errores.
- `src/hooks/usePomodoro.js`: puente React para el motor del temporizador; solo el panel del reloj se suscribe a los segundos.
- `src/lib/`: catálogo y lógica de Pomodoro/persistencia independientes de React y cubiertos por pruebas.
- `src/styles/`: estilos de la interfaz.
- `server.js`: API HTTP y archivos compilados de dist/.
- `backend/database.js`: esquema y acceso SQLite.
- `desktop/`: ventana Windows, actualizaciones y copias comprimidas.
- `scripts/astro.mjs`: arranque de compilación/desarrollo, con telemetría de Astro desactivada.
- `dist/`: salida generada de Astro; se empaqueta con Electron.

La interfaz ya no usa los controladores imperativos antiguos ni inserta pantallas con innerHTML. Los formularios y la navegación son componentes React. Astro y React son dependencias de desarrollo: el instalador incluye únicamente los archivos compilados del frontend y las dependencias del escritorio.

## Funciones

Selección inicial de materias y catálogo ampliable; configuración de materias sin pérdida de datos al desactivarlas; tareas editables con filtros, prioridad y notas; agenda diaria/semanal/mensual con bloques, repetición semanal, edición y arrastre; Pomodoro con pausas, rondas, descansos, sonido y recuperación al recargar; estadísticas y exportación JSON.

## Datos

La versión web mantiene `data/estudio.sqlite`. La aplicación Windows mantiene su ubicación de usuario existente, accesible desde su menú. La migración de interfaz no cambia el esquema ni borra tus datos. Los ajustes y el historial están en SQLite; el estado del temporizador está en el navegador. Usa una sola pestaña para controlar el reloj.

Las copias de seguridad nuevas son .sqlite.gz, deduplicadas y con retención máxima de cinco y presupuesto de 50 MiB; siempre se conserva la más reciente. Las copias anteriores sin comprimir se conservan. Se pueden importar desde el asistente inicial de escritorio.

## Windows y actualizaciones

Electron continúa siendo el contenedor de Windows; cambiar la interfaz a React no elimina su tamaño base. Se conservan español e inglés en el empaquetado. El instalador incluye su motor y no exige Node.js al usuario final.

Las actualizaciones se preparan en GitHub Releases mediante el workflow Windows installer cuando se decida publicar. No se han publicado estos cambios. El paquete local sin instalador se abre descomprimiendo todos los archivos y ejecutando StudiumFlow.exe. El instalador todavía no tiene firma digital.
