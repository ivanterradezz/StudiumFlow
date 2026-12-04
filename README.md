# Estudio

Organizador personal en español con tareas, selección de materias, método Pomodoro y agenda por horas. Backend Node.js y base de datos SQLite, sin dependencias externas.

## Iniciar en VS Code

Necesitas Node.js 22.13 o posterior (recomendado: Node.js 24).

Abre la carpeta `estudio` y ejecuta:

```sh
npm start
```

Abre **http://127.0.0.1:3210**. También puedes hacer doble clic en `iniciar.cmd` o pulsar F5 y elegir «Iniciar Estudio» en VS Code. Detén el servidor con Ctrl+C. `npm run dev` reinicia el servidor cuando editas archivos; recarga el navegador para ver los cambios.

Si estás actualizando desde la primera versión, detén el servidor anterior y vuelve a iniciarlo. La base de datos se actualiza automáticamente y conserva los datos existentes.

## Primer acceso y configuración

La primera vez se abre un selector de asignaturas. El catálogo incluye materias comunes, lenguas (castellano, valenciano e idiomas), ciencias y tecnología, humanidades y ciencias sociales, artes e informática y otras optativas. Puedes buscar sin preocuparte por tildes y añadir cualquier materia personalizada. Es un catálogo orientativo, ampliable con los nombres que use tu centro.

Selecciona al menos una asignatura y pulsa «Empezar a organizarme». Si ya tenías datos de la versión anterior, tus materias aparecen seleccionadas y tus tareas y sesiones se conservan. No se crean datos de ejemplo en instalaciones nuevas.

Desde **Configuración** puedes activar y desactivar materias, añadir otras y guardar tu selección. Desactivar conserva tareas, bloques y sesiones. Las tareas desactivadas se pueden consultar seleccionando su materia en el filtro de «Mis tareas»; los bloques existentes siguen visibles en la agenda. Desde **Asignaturas** puedes editar nombre y color.

## Tareas

Crea, edita, completa, busca y filtra tareas por asignatura y estado. Cada tarea tiene fecha de entrega, prioridad y notas opcionales. En el calendario se muestran como entregas del día; los bloques de estudio son reservas de tiempo independientes.

## Método Pomodoro

Configura en **Concentración** o **Configuración**:

- Estudio: de 1 a 180 minutos.
- Descanso corto: de 1 a 60 minutos.
- Descanso largo: de 1 a 120 minutos.
- Rondas de estudio por ciclo: de 1 a 12.
- Inicio automático de descansos y/o del siguiente periodo de estudio.
- Sonido al cambiar de fase (el navegador puede requerir interacción previa para reproducirlo).

Elige una asignatura y comienza. Puedes pausar, continuar, reiniciar el ciclo o saltar un descanso. Tras cada estudio hay un descanso corto, salvo al completar el ciclo, cuando toca uno largo. Solo los periodos de estudio completados se suman al historial y al gráfico semanal.

Los ajustes se guardan en SQLite. El temporizador activo y las sesiones pendientes de guardar se conservan en el almacenamiento local del navegador: puedes recargar y continuar. Usa una sola pestaña para controlar el temporizador. Si abres la página después de una fase vencida, se completa esa fase y la siguiente empieza al regresar; no se simulan sesiones de estudio durante horas de ausencia. Si falla la conexión, puedes reintentar el guardado sin duplicar la sesión.

Para modificar los ajustes durante un ciclo, reinícialo primero. Tampoco se puede desactivar su materia mientras tiene una sesión en curso o pendiente de guardar.

## Calendario de estudio

- Vistas de **día, semana y mes**, botón Hoy, navegación por periodos y selector de fecha.
- Pulsa una franja de media hora o «Bloque de estudio» y elige asignatura, fecha, inicio, fin, objetivo y notas.
- Las horas se pueden ajustar al minuto en el formulario. Los bloques deben comenzar y terminar en el mismo día.
- Repite una reserva semanalmente durante 2, 4, 8 o 12 semanas. Cada reserva creada se edita por separado.
- Pulsa un bloque para editarlo o eliminarlo. Arrástralo dentro de la vista horaria para cambiar de día u hora, con ajuste a medias horas.
- Se evitan solapamientos: si una franja ya está ocupada, el cambio no se guarda. Una serie semanal con conflicto no crea reservas parciales.
- En móvil se abre inicialmente la vista diaria. Puedes usar también semana con desplazamiento horizontal y mes.

Planificar tiempo no registra minutos estudiados: estos se añaden al completar un Pomodoro.

## Datos y copias

SQLite guarda la información en `data/estudio.sqlite`. Los cambios sobreviven a recargas y reinicios del servidor. Para una copia completa, detén el servidor y copia la carpeta `data`. Puedes exportar asignaturas, tareas, bloques, sesiones y configuración a JSON con «Exportar mis datos»; no se incluye importación de JSON.

Aplicación local de un solo usuario. El servidor escucha únicamente en `127.0.0.1`; no hay cuentas, sincronización entre dispositivos ni publicación en Internet. El estado del temporizador pertenece al navegador que estés usando.

## Archivos

```text
server.js                  Servidor, API, validación y migraciones SQLite
public/index.html          Interfaz y formularios
public/app.js              Resumen, tareas y navegación
public/catalog.js          Catálogo ampliable de materias
public/subject-settings.js Selección inicial y configuración de materias
public/pomodoro.js         Lógica de ciclos y transiciones
public/focus.js            Temporizador, ajustes, persistencia y sonido
public/planner.js          Agenda horaria y reservas
public/styles.css          Diseño base
public/planner.css         Diseño de las funciones nuevas
tests/                     Pruebas de API, migración y ciclos
.vscode/launch.json        Configuración de depuración
```

## Verificar

```sh
npm test
```

Las pruebas usan bases temporales y comprueban persistencia tras reiniciar, migración desde la versión anterior, selección de materias sin pérdida de datos, ajustes Pomodoro, pausas, transiciones, recuperación, guardado sin duplicados, reservas semanales, conflictos y edición de bloques. No modifican tus datos.

Puedes configurar `PORT` y `DB_PATH` mediante variables de entorno.

## Aplicación Windows (v1.0.0)

Ejecuta `npm ci` y `npm run desktop` para abrir la ventana de Windows. `npm run build:win` genera el instalador en `release/`. El instalador incluye el motor de ejecución: el usuario final no necesita Node.js ni VS Code.

Los datos se guardan en la carpeta de usuario de StudiumFlow, accesible desde el menú «StudiumFlow > Abrir carpeta de datos». Al abrir por primera vez puedes importar la base `data/estudio.sqlite` de la web. En desarrollo se copia automáticamente si existe; el original se conserva. Se guardan las cinco copias de seguridad más recientes antes del arranque y antes de instalar actualizaciones.

El menú «Buscar actualizaciones» consulta GitHub Releases. Para distribuir una actualización, aumenta la versión de package.json y package-lock.json y publica una etiqueta coincidente (por ejemplo, v1.0.1). El flujo `.github/workflows/windows-release.yml` prueba el proyecto, genera el instalador y publica el EXE, blockmap y latest.yml. Todos esos archivos deben permanecer juntos en la release pública para que el actualizador funcione. El flujo manual solo genera artefactos descargables.

El instalador actual no tiene certificado de firma de código. Antes de distribuirlo ampliamente conviene configurar un certificado de firma de Windows. Las actualizaciones requieren una release pública publicada, no un borrador.


## Historial de versiones

- **1.0.0**: primera versión estable de Windows.
- **Preliminares (pre)**: prototipos web anteriores; sus números antiguos no representan versiones estables del producto.
