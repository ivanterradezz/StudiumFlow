/** A running timer is reconstructed from its deadline; ticking seconds need no disk writes. */
export function createTimerStorage(storage, key) {
  let previous;
  return {
    save(config, timer) {
      const signature = JSON.stringify({
        config,
        timer: { ...timer, remaining: timer.running ? null : timer.remaining },
      });
      if (signature === previous) return false;
      storage.setItem(key, JSON.stringify({ config, timer }));
      previous = signature;
      return true;
    },
  };
}
