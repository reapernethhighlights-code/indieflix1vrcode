// Gaze dwell timer: fills while the centre of the view rests on one menu item,
// fires the selection when full, and resets the moment the gaze moves away.
export function createDwell({ duration = 5 } = {}) {
  let target = null;
  let elapsed = 0;
  let fired = null;

  return {
    update(id, dt) {
      if (id !== target) {
        target = id;
        elapsed = 0;
        if (id === null) fired = null;
      }
      if (id === null || id === fired) {
        return { id, progress: 0, visible: false, fire: null };
      }
      elapsed = Math.min(elapsed + Math.max(0, dt), duration);
      if (elapsed >= duration) {
        fired = id;
        elapsed = 0;
        return { id, progress: 1, visible: true, fire: id };
      }
      return { id, progress: elapsed / duration, visible: true, fire: null };
    },
    reset() {
      target = null;
      elapsed = 0;
      fired = null;
    }
  };
}
