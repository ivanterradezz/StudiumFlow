import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
} from "react";
const Context = createContext(null);
export async function request(path, method = "GET", data) {
  const response = await fetch(path, {
    method,
    headers: data ? { "Content-Type": "application/json" } : {},
    body: data ? JSON.stringify(data) : undefined,
  });
  const result = await response.json();
  if (!response.ok)
    throw Error(result.error || "No se pudo completar la operación");
  return result;
}
export function StudyProvider({ children }) {
  const [state, setState] = useState(null),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const refresh = useCallback(async () => {
    const data = await request("/api/state");
    if (!data.settings)
      throw Error("Reinicia el servidor para cargar la nueva versión.");
    setState(data);
    setError("");
  }, []);
  useEffect(() => {
    refresh().catch((e) => setError(e.message));
  }, [refresh]);
  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(""), 5000);
    return () => clearTimeout(id);
  }, [notice]);
  const mutate = async (path, method, data) => {
    await request(path, method, data);
    await refresh();
    setNotice("Cambios guardados.");
  };
  return (
    <Context.Provider value={{ state, refresh, mutate, notify: setNotice }}>
      {error ? (
        <main>
          <h1>No se pudo cargar StudiumFlow</h1>
          <p role="alert">{error}</p>
          <button onClick={() => refresh().catch((e) => setError(e.message))}>
            Reintentar
          </button>
        </main>
      ) : state ? (
        children
      ) : (
        <main>
          <p role="status">Cargando tu espacio…</p>
        </main>
      )}
      {notice && (
        <div className="toast" role="status">
          {notice}
        </div>
      )}
    </Context.Provider>
  );
}
export const useStudy = () => useContext(Context);
export function dateKey(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
export const parseDay = (day) => new Date(day + "T12:00:00");
