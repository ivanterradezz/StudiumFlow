import { useState } from "react";
import { useStudy, dateKey, parseDay } from "../hooks/useStudy.jsx";
import Modal, { SaveForm } from "./Modal.jsx";
export function TaskList({ tasks, onEdit }) {
  const { state, mutate, notify } = useStudy();
  const run = (promise) => promise.catch((e) => notify(e.message));
  return (
    <div className="task-list">
      {tasks.length ? (
        tasks.map((task) => {
          const subject = state.subjects.find((s) => s.id === task.subject_id);
          return (
            <div
              key={task.id}
              className={"task-row " + (task.done ? "completed" : "")}
            >
              <button
                className={"task-toggle " + (task.done ? "done" : "")}
                aria-label={
                  (task.done ? "Marcar pendiente: " : "Completar: ") +
                  task.title
                }
                aria-pressed={!!task.done}
                onClick={() =>
                  run(
                    mutate("/api/tasks/" + task.id, "PATCH", {
                      done: !task.done,
                    }),
                  )
                }
              >
                {task.done ? "✓" : ""}
              </button>
              <div className="task-content">
                <button className="task-title" onClick={() => onEdit(task)}>
                  {task.title}
                </button>
                <div className="task-meta">
                  <span
                    className="subject-label"
                    style={{ "--subject-color": subject?.color }}
                  >
                    {subject?.name}
                  </span>
                  <span>
                    {task.due === dateKey()
                      ? "Hoy"
                      : (task.due < dateKey() && !task.done
                          ? "Vencida · "
                          : "") +
                        parseDay(task.due).toLocaleDateString("es-ES")}
                  </span>
                </div>
              </div>
              <span className={"priority " + task.priority}>
                {task.priority}
              </span>
              <button
                className="delete-task"
                aria-label={"Eliminar " + task.title}
                onClick={() => {
                  if (confirm("¿Eliminar esta tarea?"))
                    run(mutate("/api/tasks/" + task.id, "DELETE"));
                }}
              >
                ×
              </button>
            </div>
          );
        })
      ) : (
        <p className="empty">Todo despejado por aquí.</p>
      )}
    </div>
  );
}
export function TaskEditor({ task = {}, onClose, day = dateKey() }) {
  const { state, mutate } = useStudy();
  const subjects = state.subjects.filter(
    (s) => s.active || s.id === task.subject_id,
  );
  return (
    <Modal title={task.id ? "Editar tarea" : "Nueva tarea"} onClose={onClose}>
      <SaveForm
        onSave={async (data) => {
          await mutate(
            "/api/tasks" + (task.id ? "/" + task.id : ""),
            task.id ? "PUT" : "POST",
            {
              title: data.get("title"),
              subject_id: Number(data.get("subject_id")),
              due: data.get("due"),
              priority: data.get("priority"),
              notes: data.get("notes"),
            },
          );
          onClose();
        }}
      >
        <label>
          ¿Qué vas a hacer?
          <input
            name="title"
            required
            maxLength={150}
            defaultValue={task.title}
          />
        </label>
        <div className="form-row">
          <label>
            Asignatura
            <select required name="subject_id" defaultValue={task.subject_id}>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Fecha de entrega
            <input
              name="due"
              type="date"
              required
              defaultValue={task.due || day}
            />
          </label>
        </div>
        <label>
          Prioridad
          <select name="priority" defaultValue={task.priority || "Media"}>
            {["Alta", "Media", "Baja"].map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        </label>
        <label>
          Notas
          <textarea name="notes" maxLength={3000} defaultValue={task.notes} />
        </label>
      </SaveForm>
    </Modal>
  );
}
export default function Tasks({ onEdit }) {
  const { state } = useStudy();
  const [query, setQuery] = useState(""),
    [status, setStatus] = useState("pending"),
    [subject, setSubject] = useState("");
  const tasks = state.tasks.filter(
    (t) =>
      (status === "all" || (status === "done" ? t.done : !t.done)) &&
      (subject
        ? t.subject_id === Number(subject)
        : state.subjects.some((s) => s.id === t.subject_id && s.active)) &&
      (t.title + " " + t.notes)
        .toLocaleLowerCase()
        .includes(query.toLocaleLowerCase()),
  );
  return (
    <section className="card">
      <div className="filters">
        <input
          type="search"
          placeholder="Buscar una tarea…"
          aria-label="Buscar una tarea"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <select
          aria-label="Estado"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          <option value="pending">Pendientes</option>
          <option value="done">Completadas</option>
          <option value="all">Todas</option>
        </select>
        <select
          aria-label="Asignatura"
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
        >
          <option value="">Asignaturas activas</option>
          {state.subjects.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
              {s.active ? "" : " (desactivada)"}
            </option>
          ))}
        </select>
      </div>
      <TaskList tasks={tasks} onEdit={onEdit} />
    </section>
  );
}
