// A shared "message board". Systems announce things (emit) and other systems
// listen (on), so they don't need to know about each other.
// Later: 'enemy-killed', 'level-up', 'quest-progress', 'divine-message'...
const handlers = new Map();

export const bus = {
  on(event, fn) {
    if (!handlers.has(event)) handlers.set(event, new Set());
    handlers.get(event).add(fn);
  },
  off(event, fn) {
    if (handlers.has(event)) handlers.get(event).delete(fn);
  },
  emit(event, ...args) {
    if (handlers.has(event)) for (const fn of [...handlers.get(event)]) fn(...args);
  },
};
