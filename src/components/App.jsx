import { useState } from "react";
import {
  StudyProvider,
  useStudy,
  dateKey,
  parseDay,
} from "../hooks/useStudy.jsx";
import { usePomodoro } from "../hooks/usePomodoro.js";
import Tasks, { TaskList, TaskEditor } from "./Tasks.jsx";
import Subjects, { SubjectCards, SubjectSelection } from "./Subjects.jsx";
import Focus, { PomodoroSettings } from "./Focus.jsx";
import Calendar from "./Calendar.jsx";
import Modal from "./Modal.jsx";
import SidebarIcon from "./SidebarIcon.jsx";
const views = [
  ["dashboard", "Mi resumen", "Inicio"],
  ["tasks", "Mis tareas", "Tareas"],
  ["calendar", "Calendario", "Agenda"],
  ["subjects", "Asignaturas", "Materias"],
  ["focus", "Concentración", "Pomodoro"],
  ["settings", "Configuración", "Ajustes"],
];
const titles = {
  dashboard: "Todo empieza con un buen plan.",
  tasks: "Menos ruido. Más claridad.",
  calendar: "Hazle espacio a tus planes.",
  subjects: "Cada materia, en su sitio.",
  focus: "Aquí y ahora.",
  settings: "Un espacio que se adapta a ti.",
};
function StudyApp() {
  const { state, refresh, notify } = useStudy();
  const [view, setView] = useState("dashboard"),
    [editing, setEditing] = useState(null),
    [config, setConfig] = useState(false),
    [filter, setFilter] = useState("pending");
  const timer = usePomodoro(state.settings.pomodoro, refresh, notify),
    active = state.subjects.filter((s) => s.active),
    tasks = state.tasks.filter((t) =>
      active.some((s) => s.id === t.subject_id),
    ),
    pending = tasks.filter((t) => !t.done);
  const minutes = state.sessions
    .filter((s) => dateKey(new Date(s.completed_at)) === dateKey())
    .reduce((a, s) => a + s.minutes, 0);
  const navigate = (key) => {
    setView(key);
    window.scrollTo(0, 0);
  };
  const edit = (task) => {
    if (!active.length && !task.id) {
      notify("Primero elige una asignatura en Configuración.");
      navigate("settings");
    } else setEditing(task);
  };
  const monday = parseDay(dateKey());
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(d.getDate() + i);
    return {
      day: dateKey(d),
      minutes: state.sessions
        .filter((s) => dateKey(new Date(s.completed_at)) === dateKey(d))
        .reduce((a, s) => a + s.minutes, 0),
    };
  });
  const exportData = () => {
    const url = URL.createObjectURL(
      new Blob(
        [
          JSON.stringify(
            { exported_at: new Date().toISOString(), ...state },
            null,
            2,
          ),
        ],
        { type: "application/json" },
      ),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "StudiumFlow-" + dateKey() + ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <>
      <aside className="sidebar">
        <a href="/" className="brand" aria-label="StudiumFlow, inicio">
          <span className="brand-icon" aria-hidden="true">
            <SidebarIcon name="subjects" />
          </span>
          <span className="brand-name">StudiumFlow</span>
        </a>
        <p className="sidebar-caption">TU ESPACIO DE ESTUDIO</p>
        <nav aria-label="Navegación principal">
          {views.map(([key, label, short]) => (
            <button
              key={key}
              aria-label={label}
              aria-current={view === key ? "page" : undefined}
              data-short={short}
              className={"nav-item " + (view === key ? "active" : "")}
              onClick={() => navigate(key)}
            >
              <span className={`react-nav-icon nav-icon-${key}`}>
                <SidebarIcon name={key} />
              </span>
              <span className="nav-label">{label}</span>
              {key === "tasks" && (
                <span className="nav-count">{pending.length}</span>
              )}
            </button>
          ))}
        </nav>
        <div className="sidebar-note">
          <span className="sparkle">✧</span>
          <strong>Un paso cada día.</strong>
          <p>Los pequeños avances también cuentan.</p>
        </div>
        <div className="local-profile">
          <span className="avatar">YO</span>
          <div>
            <strong>Mi espacio personal</strong>
            <small>Guardado en este equipo</small>
          </div>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <span className="mobile-brand">StudiumFlow</span>
          <div className="breadcrumb">
            Mi espacio / <strong>{views.find((v) => v[0] === view)[1]}</strong>
          </div>
          <span className="date-label">
            {new Date().toLocaleDateString("es-ES", {
              weekday: "long",
              day: "numeric",
              month: "long",
            })}
          </span>
        </header>
        <main className="view-content" key={view}>
          <div className="page-heading">
            <div>
              <div className="eyebrow">A TU RITMO, PERO SIN PAUSA</div>
              <h1>{titles[view]}</h1>
              <p>Tu espacio para aprender, a tu manera.</p>
            </div>
            <button className="button primary" onClick={() => edit({})}>
              ＋ Nueva tarea
            </button>
          </div>
          {view === "dashboard" && (
            <>
              <div className="stats">
                {[
                  [pending.length, "Tareas pendientes"],
                  [tasks.length - pending.length, "Tareas completadas"],
                  [minutes + " min", "Concentración hoy"],
                  [active.length, "Asignaturas activas"],
                ].map(([n, label]) => (
                  <div className="stat" key={label}>
                    <span className="icon-tile">✧</span>
                    <div>
                      <strong>{n}</strong>
                      <small>{label}</small>
                    </div>
                  </div>
                ))}
              </div>
              <div className="dashboard-grid">
                <section className="card tasks-card">
                  <div className="card-heading">
                    <h2>Tu próximo paso</h2>
                    <button
                      className="text-button"
                      onClick={() => navigate("tasks")}
                    >
                      Ver todas
                    </button>
                  </div>
                  <div className="tabs">
                    {[
                      ["pending", "Pendientes"],
                      ["today", "Para hoy"],
                      ["done", "Completadas"],
                    ].map(([key, label]) => (
                      <button
                        key={key}
                        className={filter === key ? "active" : ""}
                        onClick={() => setFilter(key)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <TaskList
                    tasks={tasks
                      .filter((t) =>
                        filter === "done"
                          ? t.done
                          : !t.done &&
                            (filter !== "today" || t.due === dateKey()),
                      )
                      .slice(0, 4)}
                    onEdit={edit}
                  />
                </section>
                <Focus
                  timer={timer}
                  history={false}
                  onSettings={() => setConfig(true)}
                />
                <section className="card subjects-card">
                  <div className="card-heading">
                    <h2>Tus asignaturas</h2>
                    <button
                      className="text-button"
                      onClick={() => navigate("subjects")}
                    >
                      Gestionar
                    </button>
                  </div>
                  <SubjectCards limit={3} />
                </section>
                <section className="card week-card">
                  <div className="card-heading">
                    <h2>Esta semana</h2>
                  </div>
                  <div className="week-total">
                    <strong>{week.reduce((a, d) => a + d.minutes, 0)}</strong>
                    <span>minutos de estudio</span>
                  </div>
                  <div className="week-chart">
                    {week.map((d, i) => (
                      <div
                        className={
                          "chart-day " + (d.day === dateKey() ? "today" : "")
                        }
                        key={d.day}
                        title={d.minutes + " minutos"}
                      >
                        <div
                          className="chart-bar"
                          style={{
                            "--height":
                              Math.max(
                                4,
                                (d.minutes /
                                  Math.max(60, ...week.map((d) => d.minutes))) *
                                  65,
                              ) + "px",
                          }}
                        />
                        <span>{["L", "M", "X", "J", "V", "S", "D"][i]}</span>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            </>
          )}
          {view === "tasks" && <Tasks onEdit={edit} />}
          {view === "subjects" && <Subjects />}
          {view === "calendar" && <Calendar onEditTask={edit} />}
          {view === "focus" && (
            <Focus timer={timer} onSettings={() => setConfig(true)} />
          )}
          {view === "settings" && (
            <div className="settings-layout">
              <section className="card">
                <div className="card-heading">
                  <h2>Tus asignaturas</h2>
                </div>
                <div className="settings-body">
                  <SubjectSelection protectedIds={timer.protectedIds} />
                </div>
              </section>
              <section className="card">
                <div className="card-heading">
                  <h2>Tu método Pomodoro</h2>
                </div>
                <div className="settings-body">
                  <PomodoroSettings timer={timer} />
                </div>
              </section>
            </div>
          )}
        </main>
        <footer>
          StudiumFlow <span>Tu espacio personal de estudio.</span>
          <button className="text-button" onClick={exportData}>
            Exportar mis datos
          </button>
        </footer>
      </div>
      {!state.settings.onboarded && (
        <Modal title="¿Qué vas a estudiar?" locked>
          <SubjectSelection />
        </Modal>
      )}
      {editing && (
        <TaskEditor task={editing} onClose={() => setEditing(null)} />
      )}
      {config && (
        <Modal title="Configura tu Pomodoro" onClose={() => setConfig(false)}>
          <PomodoroSettings timer={timer} />
        </Modal>
      )}
    </>
  );
}
export default function App() {
  return (
    <StudyProvider>
      <StudyApp />
    </StudyProvider>
  );
}
