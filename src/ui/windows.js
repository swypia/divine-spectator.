// Keeps track of which pop-up windows (System, Pause, Settings, Credits) are open.
// The game pauses while any of them is open.
const order = []; // open window ids, last = on top
const listeners = new Set();

const el = (id) => document.getElementById(id);
const changed = () => listeners.forEach((fn) => fn());

export const windows = {
  show(id) {
    const node = el(id);
    if (!node) return;
    node.classList.remove('hidden');
    const i = order.indexOf(id);
    if (i >= 0) order.splice(i, 1);
    order.push(id);
    node.style.zIndex = String(40 + order.length);
    changed();
  },
  hide(id) {
    const node = el(id);
    if (node) node.classList.add('hidden');
    const i = order.indexOf(id);
    if (i >= 0) order.splice(i, 1);
    changed();
  },
  isOpen(id) {
    return order.includes(id);
  },
  any() {
    return order.length > 0;
  },
  top() {
    return order[order.length - 1] || null;
  },
  closeAll() {
    for (const id of [...order]) {
      const node = el(id);
      if (node) node.classList.add('hidden');
    }
    order.length = 0;
    changed();
  },
  onChange(fn) {
    listeners.add(fn);
  },
};
