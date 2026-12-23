import { bus } from '../core/eventBus.js';
import { audio } from '../core/audio.js';
import { settings, onSettingChange } from '../core/settings.js';

// The Gods' chat window in the top-left corner. Shows the last few messages;
// the full history is in System > Divine.
const MAX_SHOWN = 6;

export function initChat() {
  const list = document.getElementById('chat-list');
  const box = document.getElementById('chat');
  const toggle = document.getElementById('chat-toggle');

  const apply = () => box.classList.toggle('hidden', !settings.chat);
  apply();
  onSettingChange((k) => { if (k === 'chat') apply(); });

  toggle.addEventListener('click', () => {
    const collapsed = box.classList.toggle('collapsed');
    toggle.textContent = collapsed ? '+' : '–';
  });

  bus.on('god-message', (m) => {
    const row = document.createElement('div');
    row.className = 'msg';
    const who = document.createElement('b');
    who.textContent = m.name;
    who.style.color = m.color;
    const title = document.createElement('small');
    title.textContent = m.title;
    const text = document.createElement('span');
    text.textContent = m.text; // textContent: safe even if a name contains < or >
    row.append(who, title, text);
    row.style.setProperty('--god', m.color);
    list.appendChild(row);
    while (list.children.length > MAX_SHOWN) list.firstChild.remove();
    // old messages fade so the newest stands out
    [...list.children].forEach((c, i, arr) => {
      c.style.opacity = String(0.45 + 0.55 * ((i + 1) / arr.length));
    });
    audio.play('god');
  });

  return {
    clear() { list.innerHTML = ''; },
  };
}
