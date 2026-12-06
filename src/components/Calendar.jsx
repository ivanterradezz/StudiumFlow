import { useEffect, useRef, useState } from "react";
import { useStudy, dateKey, parseDay } from "../hooks/useStudy.jsx";
import Modal, { SaveForm } from "./Modal.jsx";
import { TaskList } from "./Tasks.jsx";
const minutes = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
const time = (m) =>
  `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const add = (day, n) => {
  const d = parseDay(day);
  d.setDate(d.getDate() + n);
  return dateKey(d);
};
export default function Calendar({ onEditTask }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timeout;
    function updateClock() {
      clearTimeout(timeout);
      const current = new Date();
      setNow(current);
      timeout = setTimeout(updateClock, 60_000 - (current.getTime() % 60_000));
    }

    updateClock();
    document.addEventListener("visibilitychange", updateClock);
    return () => {
      clearTimeout(timeout);
      document.removeEventListener("visibilitychange", updateClock);
    };
  }, []);

  const today = dateKey(now);
  const currentMinute = now.getHours() * 60 + now.getMinutes();
  const drag = useRef(null),
    suppressClick = useRef(false);
  const { state, mutate, notify } = useStudy();
  const [day, setDay] = useState(dateKey()),
    [mode, setMode] = useState(() =>
      matchMedia("(max-width:730px)").matches ? "day" : "week",
    ),
    [editing, setEditing] = useState(null);
  const date = parseDay(day),
    monday = add(day, -((date.getDay() + 6) % 7)),
    days =
      mode === "day"
        ? [day]
        : Array.from({ length: 7 }, (_, i) => add(monday, i));
  const subject = (id) => state.subjects.find((s) => s.id === id);
  const open = (date, start = 1020) => {
    if (!state.subjects.some((s) => s.active)) {
      notify("Elige una asignatura en Configuración.");
      return;
    }
    setEditing({
      day: date,
      start: time(start),
      end: time(Math.min(1439, start + 60)),
    });
  };
  const move = async (id, target, start) => {
    const block = state.blocks.find((b) => b.id === id);
    if (!block) return;
    const end = start + minutes(block.end) - minutes(block.start);
    if (end > 1439) {
      notify("El bloque debe terminar en el mismo día.");
      return;
    }
    try {
      await mutate("/api/blocks/" + id, "PUT", {
        ...block,
        day: target,
        start: time(start),
        end: time(end),
      });
      setDay(target);
    } catch (e) {
      notify(e.message);
    }
  };
  const shift = (n) => {
    if (mode === "month") {
      const d = parseDay(day);
      d.setDate(1);
      d.setMonth(d.getMonth() + n);
      setDay(dateKey(d));
    } else setDay(add(day, n * (mode === "week" ? 7 : 1)));
  };
  const monthFirst = dateKey(new Date(date.getFullYear(), date.getMonth(), 1)),
    monthStart = add(monthFirst, -((parseDay(monthFirst).getDay() + 6) % 7));
  return (
    <>
      <div className="calendar-toolbar">
        <div className="calendar-controls">
          <button
            className="button secondary"
            onClick={() => setDay(dateKey())}
          >
            Hoy
          </button>
          <button
            className="icon-button"
            onClick={() => shift(-1)}
            aria-label="Periodo anterior"
          >
            ‹
          </button>
          <button
            className="icon-button"
            onClick={() => shift(1)}
            aria-label="Periodo siguiente"
          >
            ›
          </button>
          <h2>
            {date.toLocaleDateString("es-ES", {
              month: "long",
              year: "numeric",
            })}
          </h2>
        </div>
        <div className="calendar-controls">
          <input
            aria-label="Ir a una fecha"
            type="date"
            value={day}
            onChange={(e) => e.target.value && setDay(e.target.value)}
          />
          <div className="segmented">
            {[
              ["day", "Día"],
              ["week", "Semana"],
              ["month", "Mes"],
            ].map(([key, label]) => (
              <button
                key={key}
                className={mode === key ? "active" : ""}
                onClick={() => setMode(key)}
              >
                {label}
              </button>
            ))}
          </div>
          <button className="button primary" onClick={() => open(day)}>
            Bloque de estudio
          </button>
        </div>
      </div>
      <p className="calendar-hint">
        Selecciona una hora para reservarla. Arrastra un bloque a otra franja o
        púlsalo para editarlo.
      </p>
      <section className="card calendar-card">
        {mode === "month" ? (
          <div className="calendar-grid">
            {["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"].map((s) => (
              <div className="calendar-day-name" key={s}>
                {s}
              </div>
            ))}
            {Array.from({ length: 42 }, (_, i) => {
              const d = add(monthStart, i),
                blocks = state.blocks.filter((b) => b.day === d),
                tasks = state.tasks.filter((t) => t.due === d && !t.done);
              return (
                <button
                  key={d}
                  className={
                    "calendar-cell " +
                    (d === day ? "selected" : "") +
                    (parseDay(d).getMonth() !== date.getMonth()
                      ? " outside"
                      : "")
                  }
                  onClick={() => {
                    setDay(d);
                    setMode("day");
                  }}
                >
                  <span>{parseDay(d).getDate()}</span>
                  {blocks.slice(0, 2).map((b) => (
                    <span className="calendar-task" key={b.id}>
                      {b.start} {subject(b.subject_id)?.name}
                    </span>
                  ))}
                  {tasks.length > 0 && <small>{tasks.length} tareas</small>}
                </button>
              );
            })}
          </div>
        ) : (
          <div
            className="time-scroll"
            key={mode}
            ref={(el) => {
              if (el && !el.dataset.positioned) {
                el.scrollTop = 7 * 56;
                el.dataset.positioned = "true";
              }
            }}
          >
            <div
              className={"time-sheet " + (mode === "day" ? "single-day" : "")}
              style={{ "--days": days.length }}
            >
              <div className="time-head">
                <div className="time-zone">Hora local</div>
                {days.map((d) => (
                  <div
                    key={d}
                    className={
                      "time-day-head " + (d === dateKey() ? "today" : "")
                    }
                  >
                    <button
                      onClick={() => {
                        setDay(d);
                        setMode("day");
                      }}
                    >
                      <span>
                        {parseDay(d).toLocaleDateString("es-ES", {
                          weekday: "short",
                        })}
                      </span>
                      <strong>{parseDay(d).getDate()}</strong>
                    </button>
                    <div className="all-day-tasks">
                      {state.tasks
                        .filter((t) => t.due === d && !t.done)
                        .slice(0, 2)
                        .map((t) => (
                          <button key={t.id} onClick={() => onEditTask(t)}>
                            {t.title}
                          </button>
                        ))}
                    </div>
                  </div>
                ))}
              </div>
              <div className="time-body">
                <div className="time-labels">
                  {Array.from({ length: 24 }, (_, h) => (
                    <span key={h} style={{ top: h * 56 }}>
                      {time(h * 60)}
                    </span>
                  ))}
                </div>
                {days.map((d) => (
                  <div
                    className="time-column"
                    data-calendar-day={d}
                    key={d}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      const bounds = e.currentTarget.getBoundingClientRect();
                      move(
                        Number(e.dataTransfer.getData("text/plain")),
                        d,
                        Math.max(
                          0,
                          Math.floor((e.clientY - bounds.top) / 28) * 30,
                        ),
                      );
                    }}
                  >
                    {d === today && (
                      <div
                        className="calendar-now"
                        style={{ top: (currentMinute / 60) * 56 }}
                      >
                        <time
                          dateTime={time(currentMinute)}
                          aria-label={`Hora actual: ${time(currentMinute)}`}
                        >
                          {time(currentMinute)}
                        </time>
                      </div>
                    )}
                    {Array.from({ length: 48 }, (_, slot) => (
                      <button
                        key={slot}
                        className="time-slot"
                        style={{ top: slot * 28 }}
                        aria-label={`Programar estudio ${d} a las ${time(slot * 30)}`}
                        onClick={() => {
                          setDay(d);
                          open(d, slot * 30);
                        }}
                      />
                    ))}
                    {state.blocks
                      .filter((b) => b.day === d)
                      .map((b) => (
                        <button
                          className="study-block"
                          key={b.id}
                          draggable={false}
                          onPointerDown={(e) => {
                            if (e.button !== 0) return;
                            drag.current = {
                              x: e.clientX,
                              y: e.clientY,
                              moved: false,
                            };
                            e.currentTarget.setPointerCapture(e.pointerId);
                          }}
                          onPointerMove={(e) => {
                            const start = drag.current;
                            if (!start) return;
                            const x = e.clientX - start.x,
                              y = e.clientY - start.y;
                            if (Math.hypot(x, y) < 6 && !start.moved) return;
                            start.moved = true;
                            e.currentTarget.style.transform = `translate(${x}px,${y}px)`;
                            e.currentTarget.style.zIndex = "6";
                          }}
                          onPointerCancel={(e) => {
                            drag.current = null;
                            e.currentTarget.style.transform = "";
                          }}
                          onPointerUp={(e) => {
                            const start = drag.current;
                            drag.current = null;
                            e.currentTarget.style.transform = "";
                            e.currentTarget.style.zIndex = "";
                            if (!start?.moved) return;
                            suppressClick.current = true;
                            const columns = e.currentTarget
                              .closest(".time-body")
                              .querySelectorAll("[data-calendar-day]");
                            const column = [...columns].find((c) => {
                              const r = c.getBoundingClientRect();
                              return e.clientX >= r.left && e.clientX < r.right;
                            });
                            if (column) {
                              const next =
                                Math.round(
                                  (minutes(b.start) +
                                    ((e.clientY - start.y) / 56) * 60) /
                                    30,
                                ) * 30;
                              if (next >= 0)
                                move(b.id, column.dataset.calendarDay, next);
                            }
                          }}
                          style={{
                            top: (minutes(b.start) / 60) * 56,
                            height: Math.max(
                              24,
                              ((minutes(b.end) - minutes(b.start)) / 60) * 56,
                            ),
                            "--subject-color": subject(b.subject_id)?.color,
                          }}
                          onClick={() => {
                            if (suppressClick.current) {
                              suppressClick.current = false;
                              return;
                            }
                            setEditing(b);
                          }}
                          aria-label={`${subject(b.subject_id)?.name} ${b.start} – ${b.end}`}
                        >
                          <strong>{subject(b.subject_id)?.name}</strong>
                          <span>
                            {b.start} – {b.end}
                          </span>
                          <small>{b.title}</small>
                        </button>
                      ))}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
        <div className="day-tasks">
          <h3>
            {date.toLocaleDateString("es-ES", {
              weekday: "long",
              day: "numeric",
              month: "long",
            })}
          </h3>
          <div className="day-block-list">
            {state.blocks
              .filter((b) => b.day === day)
              .map((b) => (
                <button
                  className="day-block"
                  key={b.id}
                  style={{ "--subject-color": subject(b.subject_id)?.color }}
                  onClick={() => setEditing(b)}
                >
                  <strong>
                    {b.start} – {b.end}
                  </strong>
                  {subject(b.subject_id)?.name}
                </button>
              ))}
          </div>
          <TaskList
            tasks={state.tasks.filter((t) => t.due === day)}
            onEdit={onEditTask}
          />
        </div>
      </section>
      {editing && (
        <Modal
          title={editing.id ? "Editar bloque" : "Planificar estudio"}
          onClose={() => setEditing(null)}
        >
          <SaveForm
            onSave={async (d) => {
              if (d.get("end") <= d.get("start"))
                throw Error("La hora de fin debe ser posterior al inicio.");
              await mutate(
                "/api/blocks" + (editing.id ? "/" + editing.id : ""),
                editing.id ? "PUT" : "POST",
                {
                  subject_id: Number(d.get("subject_id")),
                  title: d.get("title"),
                  day: d.get("day"),
                  start: d.get("start"),
                  end: d.get("end"),
                  notes: d.get("notes"),
                  repeat_weeks: Number(d.get("repeat_weeks") || 1),
                },
              );
              setDay(d.get("day"));
              setEditing(null);
            }}
          >
            <label>
              Asignatura
              <select
                name="subject_id"
                required
                defaultValue={editing.subject_id}
              >
                {state.subjects
                  .filter((s) => s.active || s.id === editing.subject_id)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Objetivo
              <input
                name="title"
                maxLength={150}
                defaultValue={editing.title}
              />
            </label>
            <label>
              Día
              <input
                name="day"
                type="date"
                required
                defaultValue={editing.day}
              />
            </label>
            <div className="form-row">
              <label>
                Desde
                <input
                  type="time"
                  required
                  name="start"
                  defaultValue={editing.start}
                />
              </label>
              <label>
                Hasta
                <input
                  type="time"
                  required
                  name="end"
                  defaultValue={editing.end}
                />
              </label>
            </div>
            {!editing.id && (
              <label>
                Repetir cada semana
                <select name="repeat_weeks">
                  {[1, 2, 4, 8, 12].map((n) => (
                    <option key={n} value={n}>
                      {n === 1 ? "No repetir" : `Durante ${n} semanas`}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label>
              Notas
              <textarea
                name="notes"
                maxLength={3000}
                defaultValue={editing.notes}
              />
            </label>
            {editing.id && (
              <button
                type="button"
                className="button danger"
                onClick={async () => {
                  if (confirm("¿Eliminar este bloque?"))
                    try {
                      await mutate("/api/blocks/" + editing.id, "DELETE");
                      setEditing(null);
                    } catch (e) {
                      notify(e.message);
                    }
                }}
              >
                Eliminar bloque
              </button>
            )}
          </SaveForm>
        </Modal>
      )}
    </>
  );
}
