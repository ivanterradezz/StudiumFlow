import { useState, useSyncExternalStore } from "react";
import { useStudy } from "../hooks/useStudy.jsx";
import { SaveForm } from "./Modal.jsx";
export function PomodoroSettings({ timer }) {
  const { state, mutate } = useStudy(),
    config = state.settings.pomodoro;
  return (
    <SaveForm
      key={JSON.stringify(config)}
      label="Guardar Pomodoro"
      onSave={async (d) => {
        if (timer.engine.busy)
          throw Error("Reinicia el ciclo antes de cambiar los tiempos.");
        const p = {};
        for (const key of ["focus", "short", "long", "cycles"])
          p[key] = Number(d.get(key));
        for (const key of ["autoBreak", "autoFocus", "sound"])
          p[key] = d.has(key);
        await mutate("/api/settings", "PUT", { pomodoro: p });
      }}
    >
      <p className="help-text">
        Alterna rondas de estudio y descansos. Al completar un ciclo toca un
        descanso largo.
      </p>
      <div className="form-row">
        {[
          ["focus", "Estudio (minutos)", 180],
          ["short", "Descanso corto (minutos)", 60],
          ["long", "Descanso largo (minutos)", 120],
          ["cycles", "Rondas por ciclo", 12],
        ].map(([key, title, max]) => (
          <label key={key}>
            {title}
            <input
              type="number"
              min="1"
              max={max}
              name={key}
              required
              defaultValue={config[key]}
            />
          </label>
        ))}
      </div>
      {[
        ["autoBreak", "Empezar descansos automáticamente"],
        ["autoFocus", "Empezar estudio automáticamente"],
        ["sound", "Sonido al cambiar de fase"],
      ].map(([key, title]) => (
        <label className="switch-label" key={key}>
          <input name={key} type="checkbox" defaultChecked={config[key]} />
          {title}
        </label>
      ))}
    </SaveForm>
  );
}
export default function Focus({ timer, onSettings, history = true }) {
  useSyncExternalStore(timer.subscribe, timer.getSnapshot);
  const { state } = useStudy(),
    { engine, act, retry } = timer;
  const [subject, setSubject] = useState("");
  const active = state.subjects.filter((s) => s.active);
  const selected = engine.subjectId || Number(subject) || active[0]?.id;
  return (
    <div className={history ? "focus-layout" : ""}>
      <section
        className={
          "card focus-card " + (engine.phase !== "focus" ? "on-break" : "")
        }
      >
        <div className="chip">MÉTODO POMODORO</div>
        <h2>Una cosa a la vez.</h2>
        <div className="pomodoro-status">
          <strong>
            {
              {
                focus: "Concentración",
                short: "Descanso corto",
                long: "Descanso largo",
              }[engine.phase]
            }
          </strong>
          <span>
            {engine.completed} rondas completadas · {engine.config.cycles} por
            ciclo
          </span>
        </div>
        <div
          className="timer-ring"
          style={{
            "--progress": `${(1 - engine.remaining / engine.seconds) * 100}%`,
          }}
        >
          <div>
            <strong>
              {String(Math.floor(engine.remaining / 60)).padStart(2, "0")}:
              {String(engine.remaining % 60).padStart(2, "0")}
            </strong>
            <span>
              {engine.running ? "Este momento es para ti" : "A tu ritmo"}
            </span>
          </div>
        </div>
        <select
          aria-label="Asignatura de la sesión"
          value={selected || ""}
          disabled={engine.busy}
          onChange={(e) => setSubject(e.target.value)}
        >
          {active.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <div className="timer-buttons">
          <button
            className="button primary"
            disabled={!selected && engine.phase === "focus"}
            onClick={() => act("toggle", selected)}
          >
            {engine.running
              ? "Pausar"
              : engine.remaining < engine.seconds
                ? "Continuar"
                : engine.phase === "focus"
                  ? "Empezar estudio"
                  : "Empezar descanso"}
          </button>
          <button
            className="icon-button"
            aria-label="Reiniciar ciclo"
            onClick={() => act("reset")}
          >
            ↻
          </button>
        </div>
        {engine.phase !== "focus" && (
          <button className="text-button" onClick={() => act("skip")}>
            Saltar descanso
          </button>
        )}
        <button className="text-button timer-config" onClick={onSettings}>
          Configurar Pomodoro
        </button>
        {engine.queue.length > 0 && (
          <button className="button secondary" onClick={retry}>
            Reintentar guardado ({engine.queue.length})
          </button>
        )}
        <p className="help-text">
          Solo las rondas de estudio completadas cuentan en tu progreso.
        </p>
      </section>
      {history && (
        <section className="card">
          <div className="card-heading">
            <h2>Sesiones completadas</h2>
          </div>
          {state.sessions.length ? (
            state.sessions.slice(0, 30).map((s) => (
              <div className="session-row" key={s.id}>
                <div>
                  {state.subjects.find((x) => x.id === s.subject_id)?.name}
                  <small>
                    {new Date(s.completed_at).toLocaleString("es-ES")}
                  </small>
                </div>
                <strong>{s.minutes} min</strong>
              </div>
            ))
          ) : (
            <p className="empty">Tu próxima sesión te espera.</p>
          )}
        </section>
      )}
    </div>
  );
}
