import { useEffect, useRef, useState, useCallback } from "react";
import { Pomodoro } from "../lib/pomodoro.js";
import { createTimerStorage } from "../lib/timer-storage.js";
import { request } from "./useStudy.jsx";
const key = "estudio-pomodoro-v2";
export function usePomodoro(config, refresh, notify) {
  const [engine] = useState(() => {
    let saved;
    try {
      const data = JSON.parse(localStorage.getItem(key));
      if (JSON.stringify(data?.config) === JSON.stringify(config))
        saved = data.timer;
    } catch {}
    return new Pomodoro(config, saved);
  });
  const listeners = useRef(new Set()),
    version = useRef(0);
  const subscribe = useCallback((listener) => {
    listeners.current.add(listener);
    return () => listeners.current.delete(listener);
  }, []);
  const getSnapshot = useCallback(() => version.current, []);
  const storage = useRef(createTimerStorage(localStorage, key)),
    busy = useRef(false),
    audio = useRef(null),
    signature = useRef(JSON.stringify(config));
  const persist = () => {
    try {
      storage.current.save(engine.config, engine.snapshot());
    } catch {}
    version.current++;
    listeners.current.forEach((listener) => listener());
  };
  const flush = async () => {
    if (busy.current || !engine.queue.length) return;
    busy.current = true;
    try {
      while (engine.queue.length) {
        await request("/api/sessions", "POST", engine.queue[0]);
        engine.queue.shift();
        persist();
      }
      await refresh();
    } catch (e) {
      notify("Sesión pendiente de guardar: " + e.message);
    } finally {
      busy.current = false;
    }
  };
  useEffect(() => {
    const next = JSON.stringify(config);
    if (next !== signature.current) {
      engine.config = config;
      engine.reset();
      signature.current = next;
      persist();
    }
  }, [config]);
  useEffect(() => {
    function tick() {
      const finished = engine.tick();
      if (finished) {
        notify(
          finished === "focus"
            ? "Estudio completado. Tiempo de descansar."
            : "Descanso terminado.",
        );
        if (engine.config.sound && audio.current) {
          const oscillator = audio.current.createOscillator(),
            gain = audio.current.createGain();
          gain.gain.value = 0.05;
          oscillator.connect(gain);
          gain.connect(audio.current.destination);
          oscillator.start();
          oscillator.stop(audio.current.currentTime + 0.4);
        }
        flush();
      }
      if (engine.running || finished) persist();
    }
    tick();
    flush();
    const id = setInterval(tick, 1000);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("online", flush);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("online", flush);
    };
  }, []);
  function act(action, subject) {
    if (action === "toggle") {
      try {
        audio.current ??= new AudioContext();
        audio.current.resume();
      } catch {}
      if (engine.running) engine.pause();
      else engine.start(subject);
    } else if (action === "reset") engine.reset();
    else if (action === "skip") engine.skipBreak();
    persist();
  }
  return {
    subscribe,
    getSnapshot,
    engine,
    act,
    retry: flush,
    protectedIds: () =>
      new Set([
        ...(engine.busy && engine.subjectId ? [engine.subjectId] : []),
        ...engine.queue.map((s) => s.subject_id),
      ]),
  };
}
