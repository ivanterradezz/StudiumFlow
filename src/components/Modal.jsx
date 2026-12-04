import { useEffect, useRef, useState } from "react";
export default function Modal({ title, onClose, children, locked = false }) {
  const ref = useRef(null);
  useEffect(() => {
    ref.current.showModal();
    return () => ref.current?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        if (!locked) onClose();
      }}
      aria-label={title}
    >
      <div className="dialog-heading">
        <h2>{title}</h2>
        {!locked && (
          <button className="icon-button" onClick={onClose} aria-label="Cerrar">
            ×
          </button>
        )}
      </div>
      {children}
    </dialog>
  );
}
export function SaveForm({
  onSave,
  children,
  label = "Guardar",
  className = "",
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  return (
    <form
      className={className}
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        const data = new FormData(e.currentTarget);
        setBusy(true);
        setError("");
        try {
          await onSave(data);
        } catch (e) {
          setError(e.message);
        } finally {
          setBusy(false);
        }
      }}
    >
      {children}
      {error && (
        <p role="alert" className="form-error">
          {error}
        </p>
      )}
      <div className="dialog-actions">
        <button className="button primary" type="submit" disabled={busy}>
          {busy ? "Guardando…" : label}
        </button>
      </div>
    </form>
  );
}
