import { useState } from "react";
import { useStudy } from "../hooks/useStudy.jsx";
import { catalog, palette } from "../lib/catalog.js";
import Modal, { SaveForm } from "./Modal.jsx";
const normalized = (text) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
export function SubjectSelection({ onDone, protectedIds = () => new Set() }) {
  const { state, mutate } = useStudy();
  const [query, setQuery] = useState(""),
    [custom, setCustom] = useState([]),
    [name, setName] = useState("");
  const [selected, setSelected] = useState(
    () =>
      new Set(state.subjects.filter((s) => s.active).map((s) => "id-" + s.id)),
  );
  const entries = [
    ...state.subjects.map((s) => ({
      ...s,
      key: "id-" + s.id,
      group: "Tus asignaturas",
    })),
    ...custom,
    ...catalog.flatMap(([group, names]) =>
      names
        .filter(
          (name) =>
            !state.subjects.some(
              (s) => normalized(s.name) === normalized(name),
            ),
        )
        .map((name, i) => ({
          name,
          key: "cat-" + name,
          group,
          color: palette[i % palette.length],
        })),
    ),
  ];
  const toggle = (key) =>
    setSelected((old) => {
      const next = new Set(old);
      next.has(key) ? next.delete(key) : next.add(key);
      return next;
    });
  return (
    <SaveForm
      label="Guardar asignaturas"
      onSave={async () => {
        if (!selected.size) throw Error("Selecciona al menos una asignatura.");
        const chosen = entries.filter((s) => selected.has(s.key));
        for (const id of protectedIds())
          if (!chosen.some((s) => s.id === id))
            throw Error(
              "Finaliza o reinicia el Pomodoro antes de desactivar su materia.",
            );
        await mutate("/api/subject-selection", "PUT", {
          subjects: chosen.map((s) =>
            s.id ? { id: s.id } : { name: s.name, color: s.color },
          ),
        });
        onDone?.();
      }}
    >
      <p className="help-text">
        Elige tus materias. Desactivarlas conserva tus tareas, bloques e
        historial.
      </p>
      <input
        aria-label="Buscar asignaturas"
        type="search"
        placeholder="Buscar asignatura…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <div className="custom-subject">
        <input
          aria-label="Asignatura personalizada"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={60}
          placeholder="Tu propia asignatura"
        />
        <button
          type="button"
          className="button secondary"
          onClick={() => {
            const clean = name.trim();
            if (!clean) return;
            const exists = entries.find(
              (s) => normalized(s.name) === normalized(clean),
            );
            const entry = exists || {
              key: crypto.randomUUID(),
              name: clean,
              color: palette[custom.length % palette.length],
              group: "Personalizadas",
            };
            if (!exists) setCustom([...custom, entry]);
            setSelected(new Set([...selected, entry.key]));
            setName("");
            setQuery("");
          }}
        >
          Añadir
        </button>
      </div>
      <div className="catalog-list">
        {[...new Set(entries.map((s) => s.group))].map((group) => {
          const visible = entries.filter(
            (s) =>
              s.group === group &&
              normalized(s.name).includes(normalized(query)),
          );
          return visible.length ? (
            <fieldset className="catalog-group" key={group}>
              <legend>{group}</legend>
              <div className="catalog-options">
                {visible.map((s) => (
                  <label
                    key={s.key}
                    className={
                      "catalog-option " +
                      (selected.has(s.key) ? "selected" : "")
                    }
                  >
                    <input
                      type="checkbox"
                      checked={selected.has(s.key)}
                      onChange={() => toggle(s.key)}
                    />
                    <span style={{ color: s.color }}>●</span>
                    {s.name}
                  </label>
                ))}
              </div>
            </fieldset>
          ) : null;
        })}
      </div>
      <p>{selected.size} asignaturas seleccionadas</p>
    </SaveForm>
  );
}
export function SubjectCards({ limit, onEdit }) {
  const { state } = useStudy();
  return (
    <div className="subject-grid expanded">
      {state.subjects
        .filter((s) => s.active)
        .slice(0, limit)
        .map((s) => {
          const tasks = state.tasks.filter((t) => t.subject_id === s.id),
            done = tasks.filter((t) => t.done).length;
          return (
            <article
              className="subject-mini"
              key={s.id}
              style={{ "--subject-color": s.color }}
            >
              <span className="subject-book">▥</span>
              <h3>{s.name}</h3>
              <p>{tasks.length - done} tareas pendientes</p>
              <progress max={Math.max(1, tasks.length)} value={done} />
              <div className="subject-progress">
                {done} de {tasks.length} completadas
              </div>
              {onEdit && (
                <button className="text-button" onClick={() => onEdit(s)}>
                  Editar nombre y color
                </button>
              )}
            </article>
          );
        })}
    </div>
  );
}
export default function Subjects() {
  const [editing, setEditing] = useState(null);
  const { mutate } = useStudy();
  return (
    <>
      <div className="section-actions">
        <p>Organiza tus materias desde Configuración.</p>
        <button className="button secondary" onClick={() => setEditing({})}>
          Nueva asignatura
        </button>
      </div>
      <SubjectCards onEdit={setEditing} />
      {editing && (
        <Modal title="Asignatura" onClose={() => setEditing(null)}>
          <SaveForm
            onSave={async (d) => {
              await mutate(
                "/api/subjects" + (editing.id ? "/" + editing.id : ""),
                editing.id ? "PUT" : "POST",
                { name: d.get("name"), color: d.get("color") },
              );
              setEditing(null);
            }}
          >
            <label>
              Nombre
              <input
                name="name"
                required
                maxLength={60}
                defaultValue={editing.name}
              />
            </label>
            <label>
              Color
              <input
                name="color"
                type="color"
                defaultValue={editing.color || palette[0]}
              />
            </label>
          </SaveForm>
        </Modal>
      )}
    </>
  );
}
