// A shared "message board". Systems announce things (emit) and other systems
// listen (on), so they don't need to know about each other.
// Events used: 'notify', 'char-changed', 'inventory-changed', 'god-message', 'toast'
const handlers = new Map();

export const bus = {
  on(event, fn) {
    if (!handlers.has(event)) handlers.set(event, new Set());
    handlers.get(event).add(fn);
    return () => bus.off(event, fn);
  },
  off(event, fn) {
    if (handlers.has(event)) handlers.get(event).delete(fn);
  },
  emit(event, ...args) {
    if (!handlers.has(event)) return;
    for (const fn of [...handlers.get(event)]) {
      try {
        fn(...args);
      } catch (e) {
        console.error(`[bus] handler for "${event}" failed`, e);
      }
    }
  },
};
