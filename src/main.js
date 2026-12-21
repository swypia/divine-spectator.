import './style.css';
import { Game } from './game/Game.js';
import { Input } from './core/input.js';
import { hud } from './ui/hud.js';
import { loadModels } from './art/actors.js';
import { hasSave, deleteSave } from './core/saveManager.js';

const $ = (id) => document.getElementById(id);

hud.init();
const input = new Input();
const game = new Game($('view'), input, hud);

function setScreen({ menu = false, playing = false }) {
  $('menu').classList.toggle('hidden', !menu);
  hud.show(playing);
  $('touch').classList.toggle('hidden', !(playing && input.isTouch));
  $('keys-help').classList.toggle('hidden', !(playing && !input.isTouch));
}

function showMenu() {
  game.stop();
  $('btn-continue').classList.toggle('hidden', !hasSave());
  $('btn-new').textContent = 'NEW GAME';
  confirming = false;
  setScreen({ menu: true });
}

function startGame(continueGame) {
  setScreen({ playing: true });
  game.start(continueGame);
}

let confirming = false;
$('btn-continue').addEventListener('click', () => startGame(true));
$('btn-new').addEventListener('click', () => {
  // With an existing save, ask for a second tap so progress isn't erased by accident.
  if (hasSave() && !confirming) {
    confirming = true;
    $('btn-new').textContent = 'TAP AGAIN: ERASES YOUR SAVE';
    setTimeout(() => {
      confirming = false;
      $('btn-new').textContent = 'NEW GAME';
    }, 3000);
    return;
  }
  deleteSave();
  startGame(false);
});
game.onExit = showMenu;

function describe(label, info) {
  if (!info || !info.ok) return `${label}: built-in stand-in (no model file found)`;
  return `${label}: real model loaded (animations: ${info.matched.join(', ') || 'none matched'})`;
}

async function boot() {
  const info = await loadModels(['hero', 'monster']);
  $('model-status').textContent = `${describe('Hero', info.hero)}\n${describe('Monster', info.monster)}`;
  $('loading').classList.add('hidden');
  showMenu();
}

boot();
