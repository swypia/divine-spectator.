import './style.css';
import { installErrorOverlay } from './ui/errors.js';
import { Game } from './game/Game.js';
import { Input } from './core/input.js';
import { hud } from './ui/hud.js';
import { initChat } from './ui/chat.js';
import { systemWindow } from './ui/systemWindow.js';
import { menus } from './ui/menus.js';
import { windows } from './ui/windows.js';
import { loadModels } from './art/actors.js';
import { hasSave, deleteSave } from './core/saveManager.js';
import { fullscreen } from './core/fullscreen.js';
import { audio } from './core/audio.js';

installErrorOverlay();

const $ = (id) => document.getElementById(id);
const ICON_ENTER = 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5';
const ICON_EXIT = 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5';

hud.init();
const chat = initChat();
const input = new Input();
const game = new Game($('view'), input, hud);
systemWindow.init(game);

let screen = 'loading'; // 'menu' | 'play'
let rotateShown = false;

function refreshPause() {
  game.setPaused(screen === 'play' && (windows.any() || rotateShown));
}
windows.onChange(refreshPause);

function setScreen(s) {
  screen = s;
  $('menu').classList.toggle('hidden', s !== 'menu');
  hud.show(s === 'play');
  $('touch').classList.toggle('hidden', !(s === 'play' && input.isTouch));
  $('keys-help').classList.toggle('hidden', !(s === 'play' && !input.isTouch));
  refreshPause();
}

function showMenu() {
  windows.closeAll();
  game.stop(true);
  game.showBackdrop();
  chat.clear();
  $('btn-continue').classList.toggle('hidden', !hasSave());
  $('btn-new').textContent = 'NEW GAME';
  confirming = false;
  setScreen('menu');
}

function startGame(continueGame) {
  windows.closeAll();
  chat.clear();
  game.start(continueGame);
  setScreen('play');
}

menus.init({
  onHome: showMenu,
  openSystem: () => systemWindow.open(),
  onDeleteSave: () => {
    game.stop(false); // don't write the save again on the way out
    deleteSave();
    showMenu();
  },
});

// ---------- main menu ----------
let confirming = false;
$('btn-continue').addEventListener('click', () => { audio.unlock(); audio.play('click'); startGame(true); });
$('btn-new').addEventListener('click', () => {
  audio.unlock();
  // With an existing save, ask for a second tap so progress isn't erased by accident.
  if (hasSave() && !confirming) {
    confirming = true;
    audio.play('click');
    $('btn-new').textContent = 'TAP AGAIN: ERASES YOUR SAVE';
    setTimeout(() => {
      confirming = false;
      $('btn-new').textContent = 'NEW GAME';
    }, 3000);
    return;
  }
  deleteSave();
  audio.play('click');
  startGame(false);
});
$('btn-settings').addEventListener('click', () => { audio.unlock(); menus.openSettings(); });
$('btn-credits').addEventListener('click', () => { audio.unlock(); menus.openCredits(); });
window.addEventListener('pointerdown', () => audio.unlock(), { once: true });

// ---------- in-game buttons ----------
$('btn-system').addEventListener('click', () => { if (screen === 'play') systemWindow.toggle(); });
$('btn-menu').addEventListener('click', () => { if (screen === 'play' && !windows.any()) menus.openPause(); });

function toggleFullscreen() { fullscreen.toggle(); }
$('btn-fs').addEventListener('click', toggleFullscreen);
$('menu-fs').addEventListener('click', toggleFullscreen);
function syncFsIcons() {
  const d = fullscreen.isOn() ? ICON_EXIT : ICON_ENTER;
  document.querySelectorAll('#btn-fs path, #menu-fs path').forEach((p) => p.setAttribute('d', d));
  setTimeout(() => game.resize(), 150);
}
if (fullscreen.supported) {
  $('menu-fs').classList.remove('hidden');
  fullscreen.onChange(syncFsIcons);
} else {
  $('btn-fs').classList.add('hidden');
}

// ---------- keyboard: Esc and Tab / I ----------
window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  const typing = e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA');
  if (e.code === 'Escape') {
    if (typing) e.target.blur();
    const top = windows.top();
    if (top === 'system') systemWindow.close();
    else if (top) { windows.hide(top); audio.play('close'); }
    else if (screen === 'play') menus.openPause();
    return;
  }
  if (typing || screen !== 'play') return;
  if (e.code === 'Tab' || e.code === 'KeyI') {
    e.preventDefault();
    const top = windows.top();
    if (!top || top === 'system') systemWindow.toggle();
  }
});

// ---------- landscape only ----------
function checkOrientation() {
  rotateShown = window.innerHeight > window.innerWidth && window.innerWidth < 900;
  $('rotate').classList.toggle('hidden', !rotateShown);
  refreshPause();
  game.resize();
}
window.addEventListener('resize', checkOrientation);
window.addEventListener('orientationchange', () => setTimeout(checkOrientation, 150));

// ---------- start ----------
function describe(label, info) {
  if (!info || !info.ok) return `${label}: built-in stand-in (no model file found)`;
  return `${label}: real model loaded`;
}

async function boot() {
  let info = {};
  try {
    info = await loadModels(['hero', 'monster']);
  } catch (e) {
    console.error('Model loading failed', e);
  }
  $('model-status').textContent = `${describe('Hero', info.hero)}\n${describe('Monster', info.monster)}`;
  $('loading').classList.add('hidden');
  checkOrientation();
  showMenu();
}

boot();
