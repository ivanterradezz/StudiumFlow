export const defaults = {
  focus: 25,
  short: 5,
  long: 15,
  cycles: 4,
  autoBreak: true,
  autoFocus: false,
  sound: true,
};
export class Pomodoro {
  constructor(config = {}, saved = null) {
    this.config = { ...defaults, ...config };
    this.phase = "focus";
    this.completed = 0;
    this.running = false;
    this.deadline = 0;
    this.subjectId = null;
    this.remaining = this.config.focus * 60;
    this.queue = [];
    if (
      saved &&
      ["focus", "short", "long"].includes(saved.phase) &&
      Number.isFinite(saved.remaining) &&
      Number.isInteger(saved.completed) &&
      saved.completed >= 0 &&
      Array.isArray(saved.queue)
    ) {
      for (const key of [
        "phase",
        "completed",
        "running",
        "deadline",
        "subjectId",
        "remaining",
        "queue",
        "lastSubjectId",
      ])
        this[key] = saved[key];
    }
  }
  get seconds() {
    return this.config[this.phase] * 60;
  }
  get busy() {
    return (
      this.running ||
      this.remaining < this.seconds ||
      this.phase !== "focus" ||
      this.completed % this.config.cycles !== 0
    );
  }
  start(subjectId, now = Date.now()) {
    if (this.phase === "focus" && !this.subjectId) this.subjectId = subjectId;
    if (this.phase === "focus" && !this.subjectId) return false;
    if (!this.running) {
      this.deadline = now + this.remaining * 1000;
      this.running = true;
    }
    return true;
  }
  pause(now = Date.now()) {
    this.tick(now);
    if (this.running) {
      this.running = false;
      this.deadline = 0;
    }
  }
  tick(now = Date.now(), makeId = () => crypto.randomUUID()) {
    if (!this.running) return null;
    this.remaining = Math.max(0, Math.ceil((this.deadline - now) / 1000));
    if (this.remaining) return null;
    const finished = this.phase;
    this.running = false;
    this.deadline = 0;
    if (finished === "focus") {
      this.queue.push({
        subject_id: this.subjectId,
        minutes: this.config.focus,
        client_id: makeId(),
      });
      this.completed++;
      this.phase = this.completed % this.config.cycles === 0 ? "long" : "short";
    } else {
      this.phase = "focus";
      this.subjectId = null;
    }
    this.remaining = this.seconds;
    // Cada transición empieza ahora: no inventamos trabajo durante una pestaña cerrada.
    const auto =
      finished === "focus" ? this.config.autoBreak : this.config.autoFocus;
    if (auto) {
      if (this.phase === "focus") this.subjectId = this.lastSubjectId || null;
      this.start(this.subjectId, now);
    }
    if (finished === "focus") this.lastSubjectId = this.subjectId;
    return finished;
  }
  skipBreak() {
    if (this.phase === "focus") return false;
    this.running = false;
    this.deadline = 0;
    this.phase = "focus";
    this.remaining = this.seconds;
    this.subjectId = null;
    return true;
  }
  reset() {
    this.phase = "focus";
    this.completed = 0;
    this.running = false;
    this.deadline = 0;
    this.subjectId = null;
    this.remaining = this.seconds;
  }
  snapshot() {
    return {
      phase: this.phase,
      completed: this.completed,
      running: this.running,
      deadline: this.deadline,
      subjectId: this.subjectId,
      remaining: this.remaining,
      queue: this.queue,
      lastSubjectId: this.lastSubjectId,
    };
  }
}
