// If something crashes while you play, show the error ON SCREEN. That way you can
// take a screenshot and send it to me, instead of the game just freezing silently.
let box = null;
let shown = 0;

function show(text) {
  if (shown >= 3) return; // don't flood the screen
  shown++;
  if (!box) {
    box = document.createElement('div');
    box.id = 'error-box';
    document.body.appendChild(box);
  }
  const item = document.createElement('div');
  item.className = 'err';
  const pre = document.createElement('pre');
  pre.textContent = text.slice(0, 700);
  const btn = document.createElement('button');
  btn.textContent = 'Dismiss';
  btn.addEventListener('click', () => { item.remove(); shown = Math.max(0, shown - 1); });
  item.append(Object.assign(document.createElement('b'), { textContent: 'Something went wrong (screenshot this and send it to me)' }), pre, btn);
  box.appendChild(item);
}

export function installErrorOverlay() {
  window.addEventListener('error', (e) => {
    const where = e.filename ? `\n${e.filename.split('/').pop()}:${e.lineno}` : '';
    show(`${e.message}${where}`);
  });
  window.addEventListener('unhandledrejection', (e) => {
    const r = e.reason;
    show(`Promise error: ${(r && (r.stack || r.message)) || r}`);
  });
}
