import { PILL_COLORS } from './levels.js';
import { Renderer } from './render3d.js';
import pillMode from './modes/pill.js';
import puzzleMode from './modes/puzzle.js';
import golfMode from './modes/golf.js';
import zombieMode, { WEAPONS } from './modes/zombie.js';
import mowMode from './modes/mow.js';
import flowerMode, { ACT } from './modes/flower.js';
import { PuzzleScene } from './scenes/puzzle.js';
import { GolfScene } from './scenes/golf.js';
import { ZombieScene } from './scenes/zombie.js';
import { MowScene } from './scenes/mow.js';
import { FlowerScene } from './scenes/flower.js';
import { makeFlorist } from './florist.js';
import { loadPack } from './models.js';
import { HostNet, ClientNet, makeCode, cleanCode, diagnose } from './net.js';
import { CamHub } from './cam.js';

const $ = (id) => document.getElementById(id);
const PLAYER_COLORS = ['#ff6fa3', '#4fd2ff', '#ffcb47', '#86ee8a', '#c08bff', '#ff9a5c', '#5af0d2', '#ff6be0', '#a7b6ff', '#f2f2f2'];
const EMOTES = ['💗', '🤣', '👏', '🔥', '😴', '🫶'];
const MODES = { pill: pillMode, puzzle: puzzleMode, golf: golfMode, zombie: zombieMode, mow: mowMode, flower: flowerMode };
const MODE_IDS = Object.keys(MODES);
const MAX_PLAYERS = 10;
const SNAP_MS = 50;
const INPUT_MS = 33;

const store = {
  get(k, d) { try { const v = localStorage.getItem('pilahpil.' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('pilahpil.' + k, JSON.stringify(v)); } catch { /* storage unavailable */ } },
};

const S = {
  mode: null, // 'solo' | 'host' | 'client'
  world: null,
  myId: 0,
  players: new Map(),
  input: { x: 0, y: 0, a: -0.6, k: 'sweep', d: false, q: 0, gx: 0, gy: 0, jx: 0, jy: 0 },
  gamePref: 'random', // every level picks a game at random from S.games
  games: (() => {
    let g = store.get('games', null) || ['pill', 'puzzle', 'golf', 'zombie'];
    if (!store.get('gamesV2', false)) { if (!g.includes('zombie')) g = [...g, 'zombie']; store.set('gamesV2', true); store.set('games', g); }
    if (!store.get('gamesV3', false)) { if (!g.includes('mow')) g = [...g, 'mow']; store.set('gamesV3', true); store.set('games', g); }
    if (!store.get('gamesV4', false)) { if (!g.includes('flower')) g = [...g, 'flower']; store.set('gamesV4', true); store.set('games', g); }
    return g.filter((x) => MODES[x]);
  })(),
  cross: null, // zombie game: crosshair position on screen
  skipVotes: new Set(),
  golf: { yaw: 0, overview: false, auto: true, aim: null, lastX: 0, lastY: 0 },
  remoteTools: new Map(), // client-side mirror of other players' hands
  bubbles: new Map(),
  fx: [],
  emotes: [],
  phase: 'play',
  net: null,
  code: null,
  pendingEvents: [],
  lastSnap: 0,
  lastInputSent: 0,
  lastInputKey: '',
  nextId: 1,
  leaving: false,
  clearTimer: null,
  muted: store.get('muted', false),
  chatHistory: [],
  unread: 0,
  hasPointer: false,
};

const renderer = new Renderer($('cv'), $('ov'));
renderer.registerScene('puzzle', new PuzzleScene());
renderer.registerScene('golf', new GolfScene());
renderer.registerScene('zombie', new ZombieScene());
renderer.registerScene('mow', new MowScene());
const flowerScene = new FlowerScene();
renderer.registerScene('flower', flowerScene);
renderer.shotSound = shotSound;
// Fetch the 3D models early so they are ready before the first level.
for (const pack of ['zombie', 'mow', 'flower']) loadPack(pack);
const florist = makeFlorist({ S, scene: flowerScene, send: (a) => useWeapon(a), store, toast });

const cams = new CamHub({
  peer: () => (S.net ? S.net.peer : null),
  players: () => S.players,
  myId: () => S.myId,
  toast: (m) => toast(m, 3500),
  onLayout: () => {},
  onState(on) {
    $('btnCam').classList.toggle('on', on);
    $('btnCam').title = on ? 'Matikan kamera' : 'Nyalakan kamera (tanpa suara)';
    if (!S.mode || S.mode === 'solo') return;
    if (S.mode === 'client') S.net.send({ t: 'cam', on });
    else {
      const me = S.players.get(S.myId);
      if (me) me.cam = on;
      S.net.broadcast({ t: 'players', list: playerList() });
    }
  },
});

// ---------------- sound ----------------
let audio = null;
function ac() {
  if (S.muted) return null;
  if (!audio) {
    try { audio = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; }
  }
  if (audio.state === 'suspended') audio.resume();
  return audio;
}
function tone(freq, dur, type = 'sine', vol = 0.08, delay = 0) {
  const a = ac();
  if (!a) return;
  const t = a.currentTime + delay;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  o.frequency.exponentialRampToValueAtTime(freq * 1.5, t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}
let lastPop = 0;
// A tone that slides from f0 to f1 (pews, whooshes, thumps).
function sweep(f0, f1, dur, type = 'sine', vol = 0.06, delay = 0) {
  const a = ac();
  if (!a) return;
  const t = a.currentTime + delay, o = a.createOscillator(), g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

// Filtered noise (water, explosions).
let noiseBuf = null;
function noise(dur, f0, f1, vol) {
  const a = ac();
  if (!a) return;
  if (!noiseBuf) {
    noiseBuf = a.createBuffer(1, a.sampleRate, a.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const t = a.currentTime, s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  s.buffer = noiseBuf;
  f.type = 'lowpass';
  f.frequency.setValueAtTime(f0, t);
  f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(a.destination);
  s.start(t, Math.random() * 0.4, dur + 0.02);
}

// Each blaster in Kabur dari Zombi has its own sound; teammates are quieter.
let laserNote = 0;
function shotSound(w, mine) {
  const v = mine ? 1 : 0.35;
  if (w === 0) sweep(900, 380, 0.09, 'triangle', 0.06 * v);
  else if (w === 1) noise(0.3, 3800, 1500, 0.035 * v);
  else if (w === 2) sweep(520, 160, 0.05, 'square', 0.022 * v);
  else if (w === 3) sweep(260, 620, 0.22, 'sine', 0.06 * v);
  else if (w === 4) sweep(520 * Math.pow(2, [0, 4, 7, 12, 7, 4][laserNote++ % 6] / 12), 620 * Math.pow(2, [0, 4, 7, 12, 7, 4][laserNote % 6] / 12), 0.17, 'sine', 0.045 * v);
  else if (w === 5) { sweep(1900, 1300, 0.12, 'sine', 0.035 * v); sweep(2600, 2100, 0.1, 'sine', 0.02 * v, 0.04); }
}

const sfx = {
  pop(c) {
    const now = performance.now();
    if (now - lastPop < 40) return;
    lastPop = now;
    tone(520 + c * 70 + Math.random() * 40, 0.11);
  },
  nope() { tone(180, 0.12, 'triangle', 0.06); },
  snap() { tone(660, 0.06, 'square', 0.035); tone(990, 0.1, 'sine', 0.06, 0.05); },
  hole() { [0, 5, 9].forEach((st, i) => tone(700 * Math.pow(2, st / 12), 0.14, 'sine', 0.07, i * 0.07)); },
  shot() { tone(300, 0.05, 'triangle', 0.08); },
  splash() { tone(140, 0.25, 'sawtooth', 0.03); tone(90, 0.3, 'sine', 0.06, 0.05); },
  msg() { tone(880, 0.07, 'sine', 0.06); tone(1175, 0.09, 'sine', 0.06, 0.07); },
  clear() { [0, 4, 7, 12].forEach((s, i) => tone(523 * Math.pow(2, s / 12), 0.22, 'sine', 0.08, i * 0.1)); },
};

// ---------------- helpers ----------------
function toast(msg, ms = 2600) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => el.classList.remove('show'), ms);
}

function fmtTime(sec) {
  sec = Math.max(0, Math.floor(sec));
  return `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
}

function cleanName(s) {
  return String(s || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 16) || 'Teman';
}

function cleanChat(s) {
  return String(s || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 100);
}

function playerList() {
  return [...S.players.values()].map((p) => ({ id: p.id, name: p.name, color: p.color, score: p.score, lvl: p.lvl, peer: p.peer || '', cam: !!p.cam }));
}

function freeColor() {
  const used = new Set([...S.players.values()].map((p) => p.color));
  return PLAYER_COLORS.find((c) => !used.has(c)) || PLAYER_COLORS[S.players.size % PLAYER_COLORS.length];
}

function addChat(name, color, text, sys = false, mine = false) {
  const li = document.createElement('li');
  if (mine) li.className = 'mine';
  if (sys) {
    li.className = 'sys';
    li.textContent = text;
  } else {
    const b = document.createElement('b');
    b.style.color = color;
    b.textContent = name + ': ';
    li.append(b, document.createTextNode(text));
  }
  const log = $('chatLog');
  log.append(li);
  while (log.children.length > 60) log.firstChild.remove();
  log.scrollTop = log.scrollHeight;
}

// ---------------- UI ----------------
function renderPlayers() {
  const ul = $('players');
  ul.textContent = '';
  const list = [...S.players.values()].sort((a, b) => b.score - a.score);
  for (const p of list) {
    const li = document.createElement('li');
    if (p.id === S.myId) li.className = 'me';
    const dot = document.createElement('span');
    dot.className = 'dot';
    dot.style.background = p.color;
    const nm = document.createElement('span');
    nm.className = 'nm';
    nm.textContent = p.id === S.myId ? `${p.name} (kamu)` : p.name;
    const sc = document.createElement('span');
    sc.className = 'sc';
    sc.textContent = p.score;
    li.append(dot, nm, sc);
    ul.append(li);
  }
  $('playerCount').textContent = `(${S.players.size}/${MAX_PLAYERS})`;
}
let playersDirty = true;

let hudKey = '';
function updateHud() {
  const w = S.world;
  if (!w) return;
  const mode = MODES[w.mode];
  const info = mode.hud(w, S.myId);
  const key = `${w.mode}|${info.count}|${info.sub}|${w.n}|${Math.floor(w.time)}`;
  if (key === hudKey) return;
  hudKey = key;
  $('hudCount').textContent = info.count;
  $('hudSub').textContent = `${mode.icon} Level ${w.n} · ${info.sub} · ⏱ ${fmtTime(w.time)}`;
}

function hintFor(mode) {
  return (mode.hints && mode.hints[S.ctrl]) || mode.hint;
}

// Show the controls, colours and title card that fit the current game.
let uiMode = null;
function applyModeUI(w, announce) {
  const mode = MODES[w.mode];
  document.body.dataset.game = w.mode;
  if (uiMode !== w.mode || applyModeUI.ctrl !== S.ctrl) {
    uiMode = w.mode;
    applyModeUI.ctrl = S.ctrl;
    $('toolSweep').hidden = !mode.ui.tools;
    $('toolGrab').hidden = !mode.ui.tools;
    const rot = !!mode.ui.rotate && (w.mode !== 'puzzle' || w.rot);
    $('rotL').hidden = !rot;
    $('rotR').hidden = !rot;
    $('hint').textContent = hintFor(mode);
  } else {
    const rot = !!mode.ui.rotate && (w.mode !== 'puzzle' || w.rot);
    $('rotL').hidden = !rot;
    $('rotR').hidden = !rot;
  }
  $('btnView').hidden = !mode.ui.view;
  $('rotL').parentElement.classList.toggle('empty', !mode.ui.tools && $('rotL').hidden && !mode.ui.view && !mode.ui.buttons);
  if (announce) { S.input.q = 0; $('btnSkip').disabled = false; renderGamesPanel(); stick.keys.clear(); stickEnd(); S.golf.overview = false; $('btnView').classList.remove('on'); }
  if (w.mode === 'golf' && announce) {
    S.golf.auto = true;
    S.golf.aim = null;
    const me = w.balls.get(S.myId);
    S.golf.yaw = me ? w.routeYaw(me.x, me.y) : 0;
  }
  if (announce) {
    const b = $('banner');
    b.querySelector('.b-icon').textContent = mode.icon;
    b.querySelector('.b-name').textContent = mode.name;
    b.querySelector('.b-level').textContent = `Level ${w.n}`;
    b.querySelector('.b-hint').textContent = hintFor(mode);
    b.hidden = false;
    b.classList.remove('go');
    void b.offsetWidth;
    b.classList.add('go');
    clearTimeout(applyModeUI.t);
    applyModeUI.t = setTimeout(() => { b.hidden = true; }, 3200);
  }
}

function setTool(k) {
  S.input.k = k;
  $('toolSweep').classList.toggle('on', k === 'sweep');
  $('toolGrab').classList.toggle('on', k === 'grab');
}

function showGame() {
  $('lobby').hidden = true;
  $('hud').hidden = false;
  $('bar').hidden = false;
  $('side').hidden = false;
  const online = S.mode !== 'solo';
  $('roomChip').hidden = !online;
  $('roomCode').textContent = S.code || '';
  $('chatWrap').hidden = !online;
  $('btnSkip').hidden = false;
  $('btnGames').hidden = false;
  closeGamesPanel();
  $('btnCam').hidden = !online;
  $('chatLog').textContent = '';
  $('feed').textContent = '';
  $('side').classList.remove('open');
  $('sideIcon').textContent = online ? '💬' : '👥';
  setUnread(0);
  playersDirty = true;
}

function backToLobby(msg) {
  S.leaving = true;
  if (S.net) S.net.close();
  S.net = null;
  S.mode = null;
  S.world = null;
  cams.reset();
  closeGamesPanel();
  delete document.body.dataset.game;
  uiMode = null;
  S.players.clear();
  S.remoteTools.clear();
  clearTimeout(S.clearTimer);
  $('clear').hidden = true;
  $('hud').hidden = true;
  $('bar').hidden = true;
  $('side').hidden = true;
  $('lobby').hidden = false;
  setBusy(false);
  $('lobbyStatus').textContent = msg || '';
  updateBest();
  if (location.search.includes('room=')) history.replaceState(null, '', location.pathname + keepParams());
}

function keepParams() {
  const q = new URLSearchParams(location.search);
  q.delete('room');
  const s = q.toString();
  return s ? '?' + s : '';
}

function inviteLink() {
  const q = new URLSearchParams(location.search);
  q.set('room', S.code);
  return location.origin + location.pathname + '?' + q.toString();
}

function updateBest() {
  const best = store.get('best', 0);
  $('bestLine').textContent = best ? `Rekor kamu: sampai level ${best} ✨` : '';
}

function setBusy(b) {
  for (const id of ['btnSolo', 'btnHost']) $(id).disabled = b;
  $('joinForm').querySelector('button').disabled = b;
}

// ---------------- host / solo ----------------
function pickMode(sameAs) {
  if (sameAs) return sameAs;
  if (S.gamePref !== 'random' && MODES[S.gamePref]) return S.gamePref;
  const chosen = S.games.length ? S.games : MODE_IDS;
  const last = S.world ? S.world.mode : null;
  // Pick among the chosen games, avoiding the same one twice in a row.
  const options = chosen.length > 1 ? chosen.filter((m) => m !== last) : chosen;
  return options[Math.floor(Math.random() * options.length)];
}

function hostNewLevel(n, sameMode) {
  const seed = (Math.random() * 1e9) | 0;
  const mode = MODES[pickMode(sameMode)];
  S.world = mode.create(mode.makeDef(n, seed));
  S.phase = 'play';
  S.skipVotes.clear();
  S.fx = [];
  for (const p of S.players.values()) {
    p.lvl = 0;
    S.world.join(p.id);
    if (p.input && S.world.mode === 'pill') S.world.setInput(p.id, p.input, true);
    if (p.id === S.myId && S.world.tools.get(p.id)) S.world.tools.get(p.id).local = true;
  }
  $('clear').hidden = true;
  applyModeUI(S.world, true);
  if (S.net) S.net.broadcast({ t: 'level', def: S.world.describe() });
  if (S.mode === 'solo' || S.mode === 'host') {
    const best = store.get('best', 0);
    if (n > best) store.set('best', n);
  }
}

function hostHandleEvents() {
  const w = S.world;
  for (const ev of w.events) {
    if (ev.k === 'point') {
      const p = S.players.get(ev.by);
      const pts = ev.pts | 0;
      if (p && pts) { p.score += pts; p.lvl = (p.lvl || 0) + pts; playersDirty = true; }
    }
    showEvent(ev);
    S.pendingEvents.push(ev);
  }
  w.events.length = 0;
}

// Visual + sound feedback for a game event (host and guests alike).
function showEvent(ev) {
  const w = S.world;
  if (w && w.applyEvent) w.applyEvent(ev);
  const p = S.players.get(ev.by);
  if (ev.k === 'point') {
    S.fx.push({ x: ev.x, y: ev.y, c: ev.c, ring: ev.ring, text: ev.text || `+${ev.pts | 0 || 1}`, t0: performance.now(), color: p ? p.color : null, ti: ev.ti });
    if (S.fx.length > 80) S.fx.shift();
    if (w && w.mode === 'flower') florist.onPoint(ev);
    if (ev.sfx === 'snap') sfx.snap();
    else if (ev.sfx === 'hole') sfx.hole();
    else sfx.pop(ev.c | 0);
  } else if (ev.k === 'nope') {
    if (ev.by === S.myId) sfx.nope();
  } else if (ev.k === 'wrong') {
    if (ev.by === S.myId) { sfx.nope(); tone(140, 0.16, 'triangle', 0.06, 0.12); }
  } else if (ev.k === 'bell') {
    tone(1320, 0.35, 'sine', 0.05); tone(1760, 0.5, 'sine', 0.04, 0.12); // the shop door
  } else if (ev.k === 'shot') {
    sfx.shot();
  } else if (ev.k === 'splash') {
    sfx.splash();
    S.fx.push({ x: ev.x, y: ev.y, ring: '#4fc3ff', text: 'Byur! +1', t0: performance.now(), color: '#2f8fd6' });
  } else if (ev.k === 'drop') {
    if (ev.w === 'cow') {
      S.fx.push({ x: ev.x, y: ev.y, ring: '#ff5d8f', text: '🎁🐄', t0: performance.now(), color: '#ff5d8f' });
      if (ev.by === S.myId) { sfx.snap(); toast('Dapat 🐄 Sapi dari kurcaci! Ketuk ikonnya, sapinya bantu motong rumput 20 detik', 2600); }
    } else {
      const wp = WEAPONS[ev.w | 0];
      if (wp && ev.by === S.myId) { sfx.snap(); toast(`Dapat ${wp.icon} ${wp.name}! Ketuk ikonnya untuk pakai`, 2200); }
    }
  } else if (ev.k === 'boost') {
    S.fx.push({ x: ev.x, y: ev.y, ring: '#ffd84d', text: '⚡ Ngebut!', t0: performance.now(), color: '#e0a800' });
    if (ev.by === S.myId) { [0, 4, 7].forEach((st, i) => tone(600 * Math.pow(2, st / 12), 0.09, 'square', 0.04, i * 0.05)); }
  } else if (ev.k === 'cow') {
    tone(220, 0.35, 'sawtooth', 0.04); tone(170, 0.45, 'sawtooth', 0.04, 0.2); // moo
    S.fx.push({ x: ev.x, y: ev.y, ring: '#ffffff', text: 'Moo! 🐄', t0: performance.now(), color: '#ff5d8f' });
  } else if (ev.k === 'weapon') {
    if (ev.by === S.myId) sfx.hole();
  } else if (ev.k === 'boom') {
    S.fx.push({ x: ev.x, y: ev.y, ring: '#ff86c4', text: 'DUAR! 💥', t0: performance.now(), color: '#ff5fa2' });
    noise(0.55, 700, 60, 0.3); sweep(150, 38, 0.45, 'sine', 0.22);
  } else if (ev.k === 'bump') {
    tone(110, 0.12, 'square', 0.04);
  }
}

function sysMsg(m) {
  addChat('', '', m, true);
  toast(m, 2600);
  if (S.net) S.net.broadcast({ t: 'sys', m });
}

// ---- choosing games (anyone in the room can change it; the host applies it)
function cleanGames(list, fallback) {
  const out = MODE_IDS.filter((m) => list.includes(m));
  return out.length ? out : fallback;
}

function hostSetGames(games, byName) {
  S.games = games;
  if (S.mode !== 'client') store.set('games', games);
  renderGamesPanel();
  renderGamePick();
  if (S.net) {
    S.net.broadcast({ t: 'gameset', games });
    sysMsg(`🎮 ${byName || 'Seseorang'} memilih: ${games.map((g) => MODES[g].icon + ' ' + MODES[g].name).join(', ')}`);
  }
}

function hostPlayNow(mode, byName) {
  if (!S.world) return;
  if (!S.games.includes(mode)) hostSetGames(MODE_IDS.filter((m) => m === mode || S.games.includes(m)), byName);
  if (S.net) sysMsg(`▶ ${byName || 'Seseorang'} pindah ke ${MODES[mode].icon} ${MODES[mode].name}`);
  clearTimeout(S.clearTimer);
  hostNewLevel(S.world.n, mode);
}

function requestGames(games) {
  if (S.mode === 'client') { S.net.send({ t: 'setgames', games }); S.games = games; renderGamesPanel(); }
  else { const me = S.players.get(S.myId); hostSetGames(games, me && me.name); }
}

function requestPlay(mode) {
  closeGamesPanel();
  if (S.mode === 'client') { S.net.send({ t: 'playnow', mode }); toast(`Pindah ke ${MODES[mode].name}…`, 1500); }
  else { const me = S.players.get(S.myId); hostPlayNow(mode, me && me.name); }
}

function renderGamesPanel() {
  const box = $('gamesList');
  if (!box) return;
  box.textContent = '';
  const cur = S.world ? S.world.mode : null;
  for (const id of MODE_IDS) {
    const m = MODES[id];
    const on = S.games.includes(id);
    const row = document.createElement('div');
    row.className = 'gp-row' + (on ? ' on' : '') + (cur === id ? ' cur' : '');
    const tick = document.createElement('button');
    tick.type = 'button';
    tick.className = 'gp-tick';
    tick.setAttribute('aria-pressed', on ? 'true' : 'false');
    tick.title = on ? 'Ikut diacak (ketuk untuk keluarkan)' : 'Tidak diacak (ketuk untuk ikutkan)';
    tick.textContent = on ? '✓' : '';
    tick.addEventListener('click', () => {
      const next = on ? S.games.filter((g) => g !== id) : MODE_IDS.filter((g) => g === id || S.games.includes(g));
      if (!next.length) { toast('Minimal 1 game harus dicentang', 1800); return; }
      requestGames(next);
    });
    const name = document.createElement('div');
    name.className = 'gp-name';
    name.textContent = `${m.icon} ${m.name}`;
    if (cur === id) { const now = document.createElement('small'); now.textContent = 'sedang dimainkan'; name.append(now); }
    const play = document.createElement('button');
    play.type = 'button';
    play.className = 'btn primary gp-play';
    play.textContent = '▶ Main';
    play.addEventListener('click', () => requestPlay(id));
    row.append(tick, name, play);
    box.append(row);
  }
}

function openGamesPanel() { renderGamesPanel(); $('gamesPanel').hidden = false; }
function closeGamesPanel() { $('gamesPanel').hidden = true; }

function hostSkip(byName) {
  if (!S.world || S.phase !== 'play') return;
  const n = S.world.n;
  if (S.mode !== 'solo') sysMsg(`⏭️ ${byName || 'Seseorang'} melewati level ${n}`);
  else toast(`⏭️ Level ${n} dilewati`, 1800);
  hostNewLevel(n + 1);
}

function hostSkipVote(p) {
  if (!S.world || S.phase !== 'play') return;
  S.skipVotes.add(p.id);
  const need = Math.max(1, Math.ceil(S.players.size / 2));
  if (S.skipVotes.size >= need) hostSkip(p.name);
  else sysMsg(`⏭️ ${p.name} mau lewati level ini (${S.skipVotes.size}/${need}). Tekan ⏭️ kalau setuju.`);
}

function hostCheckClear() {
  const w = S.world;
  if (S.phase === 'play' && w.failed) {
    // Zombie game: the car was overrun. Try the same level again.
    S.phase = 'fail';
    const info = { t: 'fail', n: w.n, mode: w.mode };
    if (S.net) S.net.broadcast(info);
    showFail(info);
    S.clearTimer = setTimeout(() => hostNewLevel(w.n, w.mode), 3500);
    return;
  }
  if (S.phase !== 'play' || !w.done) return;
  S.phase = 'clear';
  const nextHint = S.games.length === 1 ? `${MODES[S.games[0]].name}, lebih susah` : 'permainan acak';
  const info = { t: 'clear', n: w.n, mode: w.mode, nextHint, time: w.time, list: playerList() };
  if (S.net) S.net.broadcast(info);
  showClear(info);
  S.clearTimer = setTimeout(() => hostNewLevel(w.n + 1), 5000);
}

function hostSnapshot(now) {
  if (!S.net || now - S.lastSnap < SNAP_MS) return;
  S.lastSnap = now;
  const w = S.world;
  const tl = [];
  for (const t of w.tools.values()) {
    if (!S.players.has(t.pid) || !t.seen) continue;
    tl.push([t.pid, Math.round(t.x), Math.round(t.y), +t.a.toFixed(3), t.kind === 'grab' ? 1 : 0, t.down ? 1 : 0]);
  }
  const ev = S.pendingEvents.map((e) => ({
    k: e.k, by: e.by, x: Math.round(e.x || 0), y: Math.round(e.y || 0), ring: e.ring, pts: e.pts, sfx: e.sfx, c: e.c, ti: e.ti, text: e.text, w: e.w,
  }));
  S.net.broadcast({
    t: 's', mode: w.mode, time: +w.time.toFixed(3), tl,
    sc: [...S.players.values()].map((p) => [p.id, p.score]),
    ev, ...w.snapshot(),
  });
  S.pendingEvents.length = 0;
}

const hostHandlers = {
  open(conn) {
    if (S.players.size >= MAX_PLAYERS) {
      conn.send({ t: 'full' });
      setTimeout(() => conn.close(), 300);
      return;
    }
    conn.pid = null;
  },
  data(conn, msg) {
    if (!msg || typeof msg !== 'object') return;
    if (msg.t === 'hello') {
      if (conn.pid != null || S.players.size >= MAX_PLAYERS) return;
      const id = S.nextId++;
      conn.pid = id;
      const p = { id, name: cleanName(msg.name), color: freeColor(), score: 0, lvl: 0, conn, peer: conn.peer, cam: false };
      S.players.set(id, p);
      S.world.join(id);
      conn.send({ t: 'welcome', id, code: S.code, players: playerList(), def: S.world.describe(), phase: S.phase, hist: S.chatHistory, games: S.games });
      S.net.broadcast({ t: 'players', list: playerList(), join: p.name }, conn);
      cams.sync();
      addChat('', '', `${p.name} bergabung 👋`, true);
      toast(`${p.name} bergabung 👋`);
      playersDirty = true;
      return;
    }
    const p = S.players.get(conn.pid);
    if (!p) return;
    if (msg.t === 'in') {
      p.input = msg;
      S.world.setInput(p.id, msg);
    } else if (msg.t === 'emote') {
      const e = EMOTES[msg.e | 0];
      if (!e || performance.now() - (p.lastEmote || 0) < 250) return;
      p.lastEmote = performance.now();
      S.net.broadcast({ t: 'emote', id: p.id, e: msg.e | 0 }, conn);
      spawnEmote(p.id, msg.e | 0);
    } else if (msg.t === 'chat') {
      const m = cleanChat(msg.m);
      if (!m || performance.now() - (p.lastChat || 0) < 600) return;
      p.lastChat = performance.now();
      S.net.broadcast({ t: 'chat', id: p.id, m }, conn);
      showChat(p.id, m);
    } else if (msg.t === 'skip') {
      hostSkipVote(p);
    } else if (msg.t === 'setgames') {
      if (Array.isArray(msg.games)) hostSetGames(cleanGames(msg.games, S.games), p.name);
    } else if (msg.t === 'playnow') {
      if (MODES[msg.mode]) hostPlayNow(msg.mode, p.name);
    } else if (msg.t === 'use') {
      if (S.world && S.world.use) S.world.use(p.id, msg.slot | 0);
    } else if (msg.t === 'cam') {
      p.cam = !!msg.on;
      S.net.broadcast({ t: 'players', list: playerList() });
      cams.sync();
      playersDirty = true;
    }
  },
  call(c) { cams.handleCall(c); },
  close(conn) {
    const p = S.players.get(conn.pid);
    if (!p) return;
    S.players.delete(p.id);
    S.world.leave(p.id);
    S.net.broadcast({ t: 'players', list: playerList(), left: p.name });
    cams.sync();
    addChat('', '', `${p.name} keluar`, true);
    playersDirty = true;
  },
  warn(msg) { toast(msg); },
  status(st) {
    if (st === 'away') toast('Room sempat terputus, menyambung ulang…', 3000);
    else toast('Room aktif lagi ✅ Teman bisa masuk sekarang', 3000);
  },
};

function startSolo(level) {
  S.leaving = false;
  S.mode = 'solo';
  S.code = null;
  S.myId = 0;
  S.players.clear();
  S.players.set(0, { id: 0, name: cleanName($('nameInput').value), color: PLAYER_COLORS[0], score: 0, lvl: 0 });
  hostNewLevel(level);
  showGame();
  portraitHint();
}

function portraitHint() {
  if (curGame() === 'pill' && matchMedia('(pointer: coarse)').matches) toast('1 jari = dorong · 2 jari = putar spatula ✌️', 4000);
}

async function startHost(level) {
  setBusy(true);
  $('lobbyStatus').textContent = 'Membuat room…';
  const net = new HostNet(hostHandlers);
  try {
    S.code = await net.start(makeCode());
  } catch (e) {
    setBusy(false);
    $('lobbyStatus').textContent = e.message;
    return;
  }
  S.leaving = false;
  S.net = net;
  S.mode = 'host';
  S.myId = 0;
  S.nextId = 1;
  S.chatHistory = [];
  S.players.clear();
  S.players.set(0, { id: 0, name: cleanName($('nameInput').value), color: PLAYER_COLORS[0], score: 0, lvl: 0, peer: net.peer.id, cam: false });
  hostNewLevel(level);
  showGame();
  portraitHint();
  addChat('', '', `Room ${S.code} siap. Bagikan kodenya ke teman!`, true);
  addChat('', '', 'Biarkan halaman ini tetap terbuka. Kalau kamu pindah aplikasi, teman baru bisa masuk setelah kamu balik ke sini.', true);
  setTimeout(() => toast('Tetap di halaman ini ya, biar teman bisa masuk 🙌', 4500), 1200);
  history.replaceState(null, '', inviteLink());
  setBusy(false);
}

// ---------------- client ----------------
const clientHandlers = {
  data(msg) {
    if (!msg || typeof msg !== 'object') return;
    switch (msg.t) {
      case 'welcome':
        S.myId = msg.id;
        S.code = msg.code;
        if (Array.isArray(msg.games)) S.games = cleanGames(msg.games, S.games);
        setPlayers(msg.players);
        clientLoadLevel(msg.def);
        S.phase = msg.phase === 'clear' ? 'clear' : 'play';
        if (!$('lobby').hidden) {
          showGame();
          portraitHint();
          if (Array.isArray(msg.hist)) {
            for (const h of msg.hist.slice(-30)) {
              if (h && typeof h === 'object') addChat(cleanName(h.name), String(h.color).slice(0, 9), cleanChat(h.m));
            }
          }
          addChat('', '', `Masuk ke room ${S.code}. Selamat menyortir!`, true);
        }
        break;
      case 'players':
        setPlayers(msg.list);
        if (msg.join) { toast(`${msg.join} bergabung 👋`); addChat('', '', `${msg.join} bergabung 👋`, true); }
        if (msg.left) addChat('', '', `${msg.left} keluar`, true);
        break;
      case 'level':
        clientLoadLevel(msg.def);
        $('clear').hidden = true;
        break;
      case 's':
        clientSnapshot(msg);
        break;
      case 'clear':
        S.phase = 'clear';
        showClear(msg);
        break;
      case 'fail':
        S.phase = 'fail';
        showFail(msg);
        break;
      case 'emote':
        spawnEmote(msg.id, msg.e | 0);
        break;
      case 'chat':
        showChat(msg.id, cleanChat(msg.m));
        break;
      case 'gameset':
        if (Array.isArray(msg.games)) { S.games = cleanGames(msg.games, S.games); renderGamesPanel(); }
        break;
      case 'sys':
        addChat('', '', cleanChat(msg.m), true);
        toast(cleanChat(msg.m), 2600);
        break;
      case 'full':
        backToLobby('Room sudah penuh (maks 10 orang).');
        break;
    }
  },
  close() {
    if (S.leaving) return;
    backToLobby('Host menutup room atau koneksi terputus.');
  },
  warn(msg) { toast(msg); },
  call(c) { cams.handleCall(c); },
};

function setPlayers(list) {
  const old = S.players;
  S.players = new Map();
  for (const p of list) {
    S.players.set(p.id, {
      id: p.id, name: cleanName(p.name), color: String(p.color).slice(0, 9), score: p.score | 0, lvl: p.lvl | 0,
      peer: String(p.peer || '').slice(0, 80), cam: !!p.cam,
    });
  }
  cams.sync();
  for (const id of S.remoteTools.keys()) if (!S.players.has(id)) S.remoteTools.delete(id);
  if (old !== S.players) playersDirty = true;
}

function clientLoadLevel(def) {
  const mode = def && MODES[def.mode || 'pill'];
  if (!mode) return;
  S.world = mode.create(def);
  S.phase = 'play';
  S.fx = [];
  S.remoteTools.clear();
  applyModeUI(S.world, true);
}

function clientSnapshot(msg) {
  const w = S.world;
  if (!w || (msg.mode && msg.mode !== w.mode)) return;
  w.time = +msg.time || 0;
  w.applySnapshot(msg);
  if (Array.isArray(msg.tl)) {
    for (const [pid, x, y, a, k, d] of msg.tl) {
      if (pid === S.myId) continue;
      let t = S.remoteTools.get(pid);
      if (!t) { t = { x, y, a }; S.remoteTools.set(pid, t); }
      t.tx = x; t.ty = y; t.ta = a; t.kind = k ? 'grab' : 'sweep'; t.down = !!d;
    }
  }
  if (Array.isArray(msg.sc)) {
    for (const [pid, sc] of msg.sc) {
      const p = S.players.get(pid);
      if (p && p.score !== sc) { p.score = sc; playersDirty = true; }
    }
  }
  if (Array.isArray(msg.ev)) {
    for (const ev of msg.ev) {
      if (!ev || typeof ev !== 'object') continue;
      showEvent({
        k: String(ev.k), by: ev.by, x: +ev.x || 0, y: +ev.y || 0, pts: ev.pts | 0, c: ev.c | 0, ti: ev.ti,
        ring: /^#[0-9a-f]{3,8}$/i.test(ev.ring || '') ? ev.ring : undefined,
        sfx: typeof ev.sfx === 'string' ? ev.sfx : undefined,
        text: typeof ev.text === 'string' ? ev.text.slice(0, 20) : undefined,
        w: typeof ev.w === 'number' || ev.w === 'cow' ? ev.w : undefined,
      });
    }
  }
}

async function joinRoom(code) {
  code = cleanCode(code);
  if (code.length !== 4) { $('lobbyStatus').textContent = 'Kode room terdiri dari 4 huruf.'; return; }
  setBusy(true);
  $('lobbyStatus').textContent = 'Menyambung ke room ' + code + '…';
  S.leaving = false;
  S.mode = 'client';
  S.code = code;
  const net = new ClientNet(clientHandlers);
  S.net = net;
  try {
    await net.connect(code, (st) => { $('lobbyStatus').textContent = st; });
    net.send({ t: 'hello', name: cleanName($('nameInput').value) });
    setTimeout(() => {
      if (S.net === net && !S.world) backToLobby('Room tidak merespons. Coba lagi ya.');
    }, 8000);
  } catch (e) {
    S.net = null;
    S.mode = null;
    setBusy(false);
    $('lobbyStatus').textContent = e.message;
  }
}

// ---------------- shared social bits ----------------
function toolPos(pid) {
  if (pid === S.myId) return { x: S.input.x, y: S.input.y };
  if (S.mode === 'client') return S.remoteTools.get(pid);
  return S.world && S.world.tools.get(pid);
}

function spawnEmote(pid, idx) {
  const pos = toolPos(pid);
  if (!pos || !EMOTES[idx]) return;
  S.emotes.push({ pid, x: pos.x, y: pos.y, e: EMOTES[idx], t0: performance.now() });
  if (S.emotes.length > 40) S.emotes.shift();
}

const QUICK = ['Ayo! 💪', 'Mantap 👍', 'Bantuin dong 🙏', 'Aku bagian kiri', 'Kamu bagian kanan', 'Hampir! 🔥', 'Hehe 😆', 'GG ✨'];

function chatOpen() {
  return window.innerWidth > 900 || $('side').classList.contains('open');
}

function setUnread(n) {
  S.unread = n;
  $('unread').hidden = n <= 0;
  $('unread').textContent = n > 9 ? '9+' : String(n);
}

// Short-lived message pills over the table, for phones with the chat closed.
function pushFeed(p, m) {
  const feed = $('feed');
  const el = document.createElement('div');
  el.className = 'feed-msg';
  const b = document.createElement('b');
  b.style.color = p.color;
  b.textContent = p.name + ' ';
  el.append(b, document.createTextNode(m));
  feed.append(el);
  while (feed.children.length > 3) feed.firstChild.remove();
  setTimeout(() => el.classList.add('out'), 5500);
  setTimeout(() => el.remove(), 6000);
}

function showChat(pid, m) {
  if (!m) return;
  const p = S.players.get(pid);
  if (!p) return;
  addChat(p.name, p.color, m, false, pid === S.myId);
  S.bubbles.set(pid, { text: m, until: performance.now() + 4500 });
  cams.say(pid, m);
  if (S.mode === 'host') {
    S.chatHistory.push({ name: p.name, color: p.color, m });
    if (S.chatHistory.length > 30) S.chatHistory.shift();
  }
  if (pid !== S.myId) {
    sfx.msg();
    if (!chatOpen()) { setUnread(S.unread + 1); pushFeed(p, m); }
  }
}

function sendEmote(idx) {
  if (!S.mode) return;
  if (S.mode === 'client') S.net.send({ t: 'emote', e: idx });
  else {
    if (S.net) S.net.broadcast({ t: 'emote', id: S.myId, e: idx });
    spawnEmote(S.myId, idx);
  }
  if (S.mode === 'client') spawnEmote(S.myId, idx);
}

function sendChat(m) {
  m = cleanChat(m);
  if (!m || !S.mode || S.mode === 'solo') return;
  if (S.mode === 'client') S.net.send({ t: 'chat', m });
  else S.net.broadcast({ t: 'chat', id: S.myId, m });
  showChat(S.myId, m);
}

function showFail(info) {
  $('clearTitle').textContent = 'Waduh! Mobilnya kewalahan 🧟';
  $('clearTime').textContent = 'Zombinya kebanyakan. Ayo coba lagi!';
  $('clearList').textContent = '';
  $('clear').hidden = false;
  sfx.nope();
  let left = 3;
  const tick = () => {
    $('clearNext').textContent = left > 0 ? `Level ${info.n} diulang dalam ${left}…` : 'Menyiapkan mobil…';
    left--;
    if (left >= 0 && !$('clear').hidden) setTimeout(tick, 1000);
  };
  tick();
}

function showClear(info) {
  const mode = MODES[info.mode] || MODES.pill;
  const unit = info.mode === 'puzzle' ? 'keping' : info.mode === 'golf' ? 'poin' : 'pil';
  $('clearTitle').textContent = `${mode.icon} ${mode.name} beres! ✨`;
  $('clearTime').textContent = `Waktu: ${fmtTime(info.time)}`;
  const ol = $('clearList');
  ol.textContent = '';
  const list = (info.list || []).slice().sort((a, b) => (b.lvl | 0) - (a.lvl | 0));
  if (list.length > 1) {
    for (const p of list) {
      const li = document.createElement('li');
      const b = document.createElement('b');
      b.style.color = p.color;
      b.textContent = cleanName(p.name);
      li.append(b, document.createTextNode(` — ${p.lvl | 0} ${unit}`));
      ol.append(li);
    }
  }
  $('clear').hidden = false;
  sfx.clear();
  let left = 5;
  const tick = () => {
    $('clearNext').textContent = left > 0 ? `Level ${info.n + 1} (${info.nextHint || 'permainan acak'}) mulai dalam ${left}…` : 'Menyiapkan permainan…';
    left--;
    if (left >= 0 && !$('clear').hidden) setTimeout(tick, 1000);
  };
  tick();
}

// ---------------- input ----------------
const cv = $('cv');
let pointerType = 'mouse';
let rotDir = 0;
const curGame = () => (S.world ? S.world.mode : null);
// Puzzle pieces turn in quarter steps; the counter travels with the input.
let lastStep = 0;
function stepRotate(dir) {
  const now = performance.now();
  if (now - lastStep < 160) return;
  lastStep = now;
  S.input.q = (S.input.q | 0) + dir;
}
let twistAcc = 0;

// Golf: pull back on the screen like a slingshot. The pull is turned into a
// direction on the course using the camera, so it works from any view.
function golfAim(e) {
  const a = S.golf.aim;
  if (!a) return;
  const px = a.sx - e.clientX, py = a.sy - e.clientY;
  const maxPx = Math.min(window.innerWidth, window.innerHeight) * 0.3;
  const len = Math.min(Math.hypot(px, py), maxPx);
  if (len < 4) { S.input.gx = 0; S.input.gy = 0; return; }
  const b = renderer.groundBasis();
  let wx = b.rx * px + b.fx * -py, wy = b.rz * px + b.fz * -py;
  const wl = Math.hypot(wx, wy) || 1;
  wx /= wl; wy /= wl;
  S.input.gx = Math.round(wx * len / maxPx * 170);
  S.input.gy = Math.round(wy * len / maxPx * 170);
}

// Zombie game: the crosshair. Mouse/trackpad: it follows the cursor.
// Touch: the whole screen works like a laptop trackpad (drag to move it).
function zombieAim(e, touchMove) {
  const vw = window.innerWidth, vh = window.innerHeight;
  if (!S.cross) S.cross = { x: vw / 2, y: vh * 0.42 };
  if (e.pointerType === 'touch') {
    if (touchMove && S.lastTouch) {
      S.cross.x = Math.max(8, Math.min(vw - 8, S.cross.x + (e.clientX - S.lastTouch.x) * 1.6));
      S.cross.y = Math.max(8, Math.min(vh - 8, S.cross.y + (e.clientY - S.lastTouch.y) * 1.6));
    }
    S.lastTouch = { x: e.clientX, y: e.clientY };
  } else {
    S.cross.x = e.clientX; S.cross.y = e.clientY;
  }
  S.hasPointer = true;
  const p = renderer.toWorld(S.cross.x, S.cross.y);
  S.input.x = p.x; S.input.y = p.y;
  S.input.as = S.ctrl === 'mouse' ? 0 : 1;
}

function pointerToWorld(e) {
  if (curGame() === 'zombie') { zombieAim(e, false); return; }
  S.hasPointer = true;
  const offset = e.pointerType === 'touch' ? 46 : 0; // keep the hand visible above the finger
  const p = renderer.toWorld(e.clientX, e.clientY - offset);
  S.input.x = p.x;
  S.input.y = p.y;
}

// ---- control schemes ----
// mouse: hold & drag. trackpad: click to pick up / put down (no holding).
// touch: drag with a finger, taps and big buttons; the spatula turns itself.
const CTRL_ICON = { mouse: '🖱️', trackpad: '💻', touch: '👆' };
const CTRL_NAME = { mouse: 'Mouse', trackpad: 'Trackpad', touch: 'Layar sentuh' };
function detectCtrl() {
  return matchMedia('(pointer: coarse)').matches ? 'touch' : 'mouse';
}
S.ctrl = store.get('ctrl', null) || detectCtrl();
let ctrlChosen = !!store.get('ctrl', null);
function setCtrl(c, chosen, quiet) {
  if (!CTRL_NAME[c]) return;
  S.ctrl = c;
  document.body.dataset.ctrl = c;
  if (chosen) { ctrlChosen = true; store.set('ctrl', c); }
  S.input.d = false;
  S.golf.aim = null;
  $('btnCtrl').textContent = CTRL_ICON[c];
  $('btnCtrl').title = `Kontrol: ${CTRL_NAME[c]} (klik untuk ganti)`;
  for (const b of document.querySelectorAll('#ctrlPick button')) b.classList.toggle('on', b.dataset.ctrl === c);
  if (S.world) applyModeUI(S.world, false);
  if (!quiet) toast(`Kontrol: ${CTRL_ICON[c]} ${CTRL_NAME[c]}`, 1800);
}
// A trackpad scrolls in small, smooth steps (often sideways too); a mouse
// wheel jumps in big notches. Switch once, unless the player picked a scheme.
let padHints = 0;
function sniffWheel(e) {
  if (ctrlChosen || S.ctrl !== 'mouse') return;
  const smooth = e.deltaMode === 0 && (Math.abs(e.deltaX) > 0.5 || Math.abs(e.deltaY) < 40 || !Number.isInteger(e.deltaY));
  padHints = smooth ? padHints + 1 : 0;
  if (padHints >= 6) {
    setCtrl('trackpad', false, true);
    toast('Sepertinya kamu pakai trackpad 💻 Klik sekali untuk ambil/taruh (ganti di tombol 💻 atas)', 4500);
  }
}
let manualRotAt = 0;
let press = null;
let wheelAcc = 0;

// ---- arrow pad (Babat Rumput) ----
// Eight arrows, diagonals included. Holding keeps driving; sliding the finger
// to another arrow changes direction without letting go. Arrow keys / WASD do
// the same (two at once = diagonal).
const stick = { id: null, dir: null, keys: new Set() };
const DIRS = [['r', 1, 0], ['dr', 1, 1], ['d', 0, 1], ['dl', -1, 1], ['l', -1, 0], ['ul', -1, -1], ['u', 0, -1], ['ur', 1, -1]];
function padMove(e) {
  if (e.pointerId !== stick.id) return;
  const r = $('dpad').getBoundingClientRect();
  const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
  // Near the middle the last direction stays, so sliding across never stops you.
  if (Math.hypot(dx, dy) > r.width * 0.09) stick.dir = DIRS[(Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8];
  applyStick();
}
function stickEnd(e) {
  if (e && e.pointerId !== stick.id) return;
  stick.id = null; stick.dir = null;
  applyStick();
}
function applyStick() {
  const k = stick.keys;
  let x = stick.dir ? stick.dir[1] : 0, y = stick.dir ? stick.dir[2] : 0;
  if (k.size) {
    x = (k.has('right') ? 1 : 0) - (k.has('left') ? 1 : 0);
    y = (k.has('down') ? 1 : 0) - (k.has('up') ? 1 : 0);
  }
  const on = DIRS.find((d) => d[1] === x && d[2] === y);
  for (const b of $('dpad').children) b.classList.toggle('on', !!on && b.dataset.d === on[0]);
  // Diagonal = a wide curve at full speed; straight left / right = a tight
  // turn while rolling slowly.
  S.input.jx = x * (y ? 70 : 100);
  S.input.jy = y ? y * 100 : x ? -30 : 0;
  S.hasPointer = true;
}
const STICK_KEYS = { w: 'up', arrowup: 'up', s: 'down', arrowdown: 'down', a: 'left', arrowleft: 'left', d: 'right', arrowright: 'right' };
$('dpad').addEventListener('pointerdown', (e) => {
  e.preventDefault(); e.stopPropagation(); ac();
  if (stick.id !== null) return;
  if (e.pointerType === 'touch' && S.ctrl !== 'touch') setCtrl('touch', false, true);
  try { $('dpad').setPointerCapture(e.pointerId); } catch { /* gone */ }
  stick.id = e.pointerId;
  padMove(e);
});
$('dpad').addEventListener('pointermove', padMove);
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) $('dpad').addEventListener(ev, stickEnd);
$('dpad').addEventListener('contextmenu', (e) => e.preventDefault());

// Touch: one finger moves and pushes, a second finger twists the spatula.
const touches = new Map();
let twistAngle = null;
let primaryId = null;
function twist() {
  const [a, b] = [...touches.values()];
  return Math.atan2(b.y - a.y, b.x - a.x);
}

let swipe = null; // flower shop: a finger or button held on the canvas
cv.addEventListener('pointermove', (e) => {
  pointerType = e.pointerType;
  if (curGame() === 'mow') return;
  if (curGame() === 'flower') {
    if (swipe && e.pointerId === swipe.id) {
      if (!swipe.moved && Math.abs(e.clientX - swipe.x) > 12) { swipe.moved = true; swipe.last = e.clientX; }
      if (swipe.moved) { flowerScene.slide(e.clientX - swipe.last); swipe.last = e.clientX; }
    }
    flowerScene.hover = e.pointerType === 'touch' ? -1 : flowerScene.pick(e.clientX, e.clientY);
    cv.style.cursor = flowerScene.hover >= 0 ? 'pointer' : '';
    return;
  }
  if (touches.has(e.pointerId)) {
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size >= 2 && twistAngle != null) {
      const ang = twist();
      let d = ang - twistAngle;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      manualRotAt = performance.now();
      if (curGame() === 'pill') S.input.a += d;
      else if (curGame() === 'golf') { S.golf.yaw -= d; S.golf.auto = false; }
      else if (curGame() === 'puzzle') {
        twistAcc += d;
        if (Math.abs(twistAcc) > 0.7) { stepRotate(Math.sign(twistAcc)); twistAcc = 0; }
      }
      twistAngle = ang;
      return;
    }
    if (e.pointerId !== primaryId) return;
  }
  if (curGame() === 'zombie') { zombieAim(e, true); return; }
  pointerToWorld(e);
  if (curGame() === 'golf') golfAim(e);
});
cv.addEventListener('pointerdown', (e) => {
  ac();
  pointerType = e.pointerType;
  if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
  $('emotes').classList.remove('open');
  if (e.button === 2) {
    if (curGame() === 'pill') setTool(S.input.k === 'sweep' ? 'grab' : 'sweep');
    else if (curGame() === 'puzzle') stepRotate(1);
    else if (curGame() === 'golf') toggleGolfView();
    return;
  }
  if (curGame() === 'mow') {
    if (e.pointerType === 'touch' && S.ctrl !== 'touch') setCtrl('touch', false, true);
    return;
  }
  if (e.pointerType === 'touch' && S.ctrl !== 'touch') setCtrl('touch', false, true);
  if (curGame() === 'flower') {
    if (swipe && !e.isPrimary) return; // second finger
    try { cv.setPointerCapture(e.pointerId); } catch { /* gone */ }
    swipe = { id: e.pointerId, x: e.clientX, y: e.clientY, last: e.clientX, moved: false, act: flowerScene.pick(e.clientX, e.clientY) };
    return;
  }
  if (e.pointerType !== 'touch' && S.ctrl === 'touch' && !ctrlChosen) setCtrl('mouse', false, true);

  if (S.ctrl === 'trackpad') {
    // Click toggles: first click picks up / puts the spatula down / starts
    // aiming; the next click lets go / lifts / putts.
    press = { x: e.clientX, y: e.clientY, t: performance.now(), wasDown: S.input.d };
    pointerToWorld(e);
    if (!S.input.d) {
      S.input.d = true;
      if (curGame() === 'golf') { S.golf.aim = { sx: e.clientX, sy: e.clientY }; S.input.gx = 0; S.input.gy = 0; }
    } else {
      S.input.d = false;
      S.golf.aim = null;
    }
    return;
  }

  press = { x: e.clientX, y: e.clientY, t: performance.now() };
  try { cv.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
  if (e.pointerType === 'touch') {
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (curGame() === 'zombie') {
      // Virtual trackpad: a new finger only anchors; dragging moves the crosshair.
      S.lastTouch = { x: e.clientX, y: e.clientY };
      primaryId = e.pointerId;
      zombieAim(e, false);
      S.input.d = true;
      return;
    }
    if (touches.size >= 2) {
      // Second finger: rotate instead of pushing / putting.
      S.input.d = false;
      S.golf.aim = null; S.input.gx = 0; S.input.gy = 0;
      twistAngle = twist();
      twistAcc = 0;
      return;
    }
    primaryId = e.pointerId;
  }
  pointerToWorld(e);
  S.input.d = true;
  if (curGame() === 'golf') { S.golf.aim = { sx: e.clientX, sy: e.clientY }; S.input.gx = 0; S.input.gy = 0; }
});
const release = (e) => {
  if (swipe && e.pointerId === swipe.id) {
    // A tap picks things up; a swipe only moved the shelf.
    // It counts for what was under the finger when it came down: the shelf may
    // still be gliding.
    const { act, moved } = swipe;
    swipe = null;
    if (!moved && e.type === 'pointerup') flowerTap(act);
    return;
  }
  const pr = press;
  press = null;
  const moved = pr ? Math.hypot(e.clientX - pr.x, e.clientY - pr.y) : 0;
  const quick = pr ? performance.now() - pr.t < 280 : false;
  if (S.ctrl === 'trackpad' && e.pointerType !== 'touch') {
    // Pressing, dragging and letting go still works like a normal drag.
    if (pr && !pr.wasDown && moved > 14 && !quick) { S.input.d = false; S.golf.aim = null; }
    return;
  }
  S.golf.aim = null;
  // Touch: a quick tap on a puzzle piece turns it.
  if (e.pointerType === 'touch' && pr && quick && moved < 12 && touches.size <= 1 && curGame() === 'puzzle' && S.world.rot) {
    lastStep = 0;
    stepRotate(1);
  }
  if (touches.delete(e.pointerId)) {
    if (touches.size < 2) twistAngle = null;
    if (e.pointerId === primaryId) primaryId = null;
    S.input.d = false;
    return;
  }
  S.input.d = false;
};
cv.addEventListener('pointerup', release);
cv.addEventListener('pointercancel', release);
cv.addEventListener('contextmenu', (e) => e.preventDefault());
cv.addEventListener('wheel', (e) => {
  e.preventDefault();
  sniffWheel(e);
  // Scroll amount, in pixels, along whichever axis moved most.
  const unit = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1;
  const d = (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * unit;
  manualRotAt = performance.now();
  if (curGame() === 'flower') {
    flowerScene.slide(-d * 0.8);
  } else if (curGame() === 'puzzle') {
    wheelAcc += d;
    if (Math.abs(wheelAcc) > 80) { stepRotate(Math.sign(wheelAcc)); wheelAcc = 0; }
  } else if (curGame() === 'golf') {
    S.golf.yaw += Math.max(-0.3, Math.min(0.3, d * 0.003));
    S.golf.auto = false;
  } else {
    S.input.a += Math.max(-0.35, Math.min(0.35, d * 0.0016));
  }
}, { passive: false });

window.addEventListener('keydown', (e) => {
  if (!S.mode) return;
  const typing = document.activeElement === $('chatInput');
  if (typing) {
    if (e.key === 'Escape') $('chatInput').blur();
    return;
  }
  const k = e.key.toLowerCase();
  if (k === 'q' || k === 'e') manualRotAt = performance.now();
  if (curGame() === 'mow' && STICK_KEYS[k]) { e.preventDefault(); stick.keys.add(STICK_KEYS[k]); applyStick(); return; }
  if (curGame() === 'flower' && (k === 'arrowleft' || k === 'arrowright')) { e.preventDefault(); flowerScene.page(k === 'arrowleft' ? -1 : 1); return; }
  if (curGame() === 'flower' && k === 'enter') { e.preventDefault(); if (!e.repeat) florist.act(ACT.give); return; }
  if (curGame() === 'flower' && k === 'backspace') { e.preventDefault(); $('flUndo').click(); return; }
  if (k === 'f' && (curGame() === 'zombie' || curGame() === 'mow')) { useWeapon(0); return; }
  if (e.key === 'Escape') { S.input.d = false; S.input.gx = 0; S.input.gy = 0; S.golf.aim = null; return; }
  if ((k === 'q' || k === 'e') && curGame() === 'puzzle') { if (!e.repeat) stepRotate(k === 'q' ? -1 : 1); }
  else if (k === 'q') rotDir = -1;
  else if (k === 'e') rotDir = 1;
  else if (e.code === 'Space') { e.preventDefault(); if (curGame() === 'pill') setTool(S.input.k === 'sweep' ? 'grab' : 'sweep'); }
  else if (k >= '1' && k <= '6') sendEmote(+k - 1);
  else if (e.key === 'Enter' && S.mode !== 'solo') { e.preventDefault(); $('chatInput').focus(); }
});
window.addEventListener('keyup', (e) => {
  const k = e.key.toLowerCase();
  if (STICK_KEYS[k] && stick.keys.delete(STICK_KEYS[k])) applyStick();
  if ((k === 'q' && rotDir < 0) || (k === 'e' && rotDir > 0)) rotDir = 0;
});
window.addEventListener('blur', () => { rotDir = 0; S.input.d = false; stick.keys.clear(); stickEnd(); });

function holdButton(el, dir) {
  const stop = () => { rotDir = 0; };
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    manualRotAt = performance.now();
    if (curGame() === 'puzzle') { lastStep = 0; stepRotate(dir); } else rotDir = dir;
  });
  el.addEventListener('pointerup', stop);
  el.addEventListener('pointerleave', stop);
  el.addEventListener('pointercancel', stop);
}
holdButton($('rotL'), -1);
holdButton($('rotR'), 1);
$('toolSweep').addEventListener('click', () => setTool('sweep'));
$('toolGrab').addEventListener('click', () => setTool('grab'));

EMOTES.forEach((e, i) => {
  const b = document.createElement('button');
  b.textContent = e;
  b.title = `Emote (${i + 1})`;
  b.addEventListener('click', () => { sendEmote(i); $('emotes').classList.remove('open'); });
  $('emotes').append(b);
});

$('chatForm').addEventListener('submit', (e) => {
  e.preventDefault();
  sendChat($('chatInput').value);
  $('chatInput').value = '';
  $('chatInput').blur();
});

$('btnLeave').addEventListener('click', () => backToLobby(''));
$('btnSide').addEventListener('click', () => {
  const open = $('side').classList.toggle('open');
  if (open) {
    setUnread(0);
    $('feed').textContent = '';
    const log = $('chatLog');
    log.scrollTop = log.scrollHeight;
  }
});
QUICK.forEach((q) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = q;
  b.addEventListener('click', () => sendChat(q));
  $('quick').append(b);
});
// Skip a level nobody feels like playing. Solo and the host skip at once;
// guests ask, and the level is skipped once half the room agrees.
$('btnSkip').addEventListener('click', () => {
  if (!S.world || S.phase !== 'play') return;
  if (S.mode === 'client') {
    S.net.send({ t: 'skip' });
    $('btnSkip').disabled = true;
    toast('Minta lewati level… ⏭️', 1800);
    return;
  }
  const me = S.players.get(S.myId);
  hostSkip(me ? me.name : '');
});
$('btnCopy').addEventListener('click', async () => {
  const link = inviteLink();
  try {
    await navigator.clipboard.writeText(link);
    toast('Link disalin 💌 Habis kirim, langsung balik ke sini ya biar temanmu bisa masuk', 4500);
  } catch {
    toast(link, 6000);
  }
});
$('btnCam').addEventListener('click', () => {
  if (cams.on) cams.stop();
  else cams.start();
});
$('btnEmote').addEventListener('click', () => $('emotes').classList.toggle('open'));
const canFull = !!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen);
$('btnFull').hidden = !(canFull && matchMedia('(pointer: coarse)').matches);
$('btnFull').addEventListener('click', () => {
  const d = document;
  if (d.fullscreenElement || d.webkitFullscreenElement) (d.exitFullscreen || d.webkitExitFullscreen).call(d);
  else {
    const el = d.documentElement;
    const req = el.requestFullscreen || el.webkitRequestFullscreen;
    Promise.resolve(req.call(el)).catch(() => toast('Layar penuh tidak didukung di browser ini'));
  }
});
function syncSoundBtn() { $('btnSound').textContent = S.muted ? '🔇' : '🔊'; }
$('btnSound').addEventListener('click', () => { S.muted = !S.muted; store.set('muted', S.muted); syncSoundBtn(); });
syncSoundBtn();

// ---------------- lobby ----------------
$('nameInput').value = store.get('name', '');
$('nameInput').addEventListener('change', () => store.set('name', cleanName($('nameInput').value)));
function chosenLevel() {
  return Math.max(1, Math.min(30, parseInt($('levelInput').value, 10) || 1));
}
function ensureName() {
  if (!$('nameInput').value.trim()) $('nameInput').value = 'Pil' + Math.floor(Math.random() * 900 + 100);
  store.set('name', cleanName($('nameInput').value));
}
function renderGamePick() {
  for (const b of document.querySelectorAll('#gamePick button')) {
    const on = S.games.includes(b.dataset.game);
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    b.dataset.tick = on ? '✓' : '+';
  }
}
for (const b of document.querySelectorAll('#gamePick button')) {
  b.addEventListener('click', () => {
    const g = b.dataset.game;
    if (S.games.includes(g)) {
      if (S.games.length === 1) { toast('Pilih minimal 1 game ya', 1800); return; }
      S.games = S.games.filter((x) => x !== g);
    } else S.games = MODE_IDS.filter((x) => x === g || S.games.includes(x));
    store.set('games', S.games);
    renderGamePick();
  });
}
renderGamePick();
$('btnSolo').addEventListener('click', () => { ac(); ensureName(); startSolo(chosenLevel()); });
$('btnHost').addEventListener('click', () => { ac(); ensureName(); startHost(chosenLevel()); });
$('btnView').addEventListener('click', toggleGolfView);
$('btnGames').addEventListener('click', () => ($('gamesPanel').hidden ? openGamesPanel() : closeGamesPanel()));
$('gamesClose').addEventListener('click', closeGamesPanel);
$('gamesSkip').addEventListener('click', () => { closeGamesPanel(); $('btnSkip').disabled = false; $('btnSkip').click(); });
$('gamesPanel').addEventListener('click', (e) => { if (e.target === $('gamesPanel')) closeGamesPanel(); });
$('btnCtrl').addEventListener('click', () => {
  const order = ['mouse', 'trackpad', 'touch'];
  setCtrl(order[(order.indexOf(S.ctrl) + 1) % order.length], true);
});
for (const b of document.querySelectorAll('#ctrlPick button')) {
  b.addEventListener('click', () => setCtrl(b.dataset.ctrl, true, true));
}
setCtrl(S.ctrl, false, true);
$('joinForm').addEventListener('submit', (e) => { e.preventDefault(); ac(); ensureName(); joinRoom($('codeInput').value); });
$('codeInput').addEventListener('input', () => { $('codeInput').value = cleanCode($('codeInput').value); });

// ---------------- connection check ----------------
async function runCheck() {
  const list = $('checkList');
  list.hidden = false;
  $('btnCheck').disabled = true;
  const row = (ok, running, text) => {
    const li = document.createElement('li');
    const icon = document.createElement('span');
    icon.textContent = running ? '⏳' : ok ? '✅' : '❌';
    const t = document.createElement('span');
    t.textContent = text;
    li.append(icon, t);
    return li;
  };
  const draw = (r) => {
    list.textContent = '';
    list.append(
      row(r.webrtc, false, 'Browser mendukung main bareng (WebRTC)'),
      row(r.server, r.running === 'server', 'Bisa menghubungi server room'),
      row(r.direct, r.running === 'server' || r.running === 'ice', 'Jalur langsung antar HP (STUN)'),
      row(r.relay, r.running === 'server' || r.running === 'ice', 'Jalur cadangan / relay (TURN)'),
    );
    if (r.relayInfo && r.relayInfo.configured) {
      list.append(row(r.relayInfo.ok, false, 'Tiket relay dari Worker: ' + (r.relayInfo.detail || '-')));
    }
    if (!r.running) {
      const tip = document.createElement('li');
      const sp = document.createElement('span');
      sp.className = 'tip';
      if (!r.webrtc) sp.textContent = 'Browser ini tidak mendukung. Coba buka di Chrome atau Safari terbaru (bukan browser bawaan aplikasi).';
      else if (!r.server) sp.textContent = 'Jaringan ini tidak bisa menghubungi server room. Coba ganti Wi-Fi ↔ data seluler, matikan VPN / DNS khusus, lalu cek lagi.';
      else if (r.relayInfo && r.relayInfo.configured && !r.relayInfo.ok) {
        const d = r.relayInfo.detail || '';
        sp.textContent = /HTTP 500/.test(d) ? 'Worker: variabel TURN_KEY_ID / TURN_KEY_API_TOKEN belum terisi, atau belum di-Deploy setelah diisi.'
          : /HTTP 502/.test(d) ? 'Worker: Cloudflare menolak kuncinya. Pastikan TURN_KEY_ID = Key ID dan TURN_KEY_API_TOKEN = API Token dari halaman Realtime → TURN Server (bukan API token akun).'
          : /HTTP 403/.test(d) ? 'Worker menolak situs ini. Cek ALLOWED_ORIGINS di Worker (harus https://hafidz-a.github.io).'
          : 'Worker relay belum memberi tiket. Lihat pesan di baris "Tiket relay dari Worker".';
      }
      else if (!r.direct && !r.relay) sp.textContent = 'Jaringan ini memblokir sambungan antar HP. Coba ganti jaringan.';
      else if (!r.relay) sp.textContent = 'Tiket relay ada, tapi server relay tidak bisa dihubungi dari jaringan ini. Coba jaringan lain.';
      else sp.textContent = 'Semua aman 👍';
      sp.textContent += ' Kirim screenshot ini kalau masih bermasalah.';
      tip.append(sp);
      list.append(tip);
    }
  };
  await diagnose(draw);
  $('btnCheck').disabled = false;
}
$('btnCheck').addEventListener('click', runCheck);

const roomParam = cleanCode(new URLSearchParams(location.search).get('room'));
if (roomParam) {
  $('codeInput').value = roomParam;
  $('lobbyStatus').textContent = `Kamu diundang ke room ${roomParam}. Isi nama lalu tekan Gabung.`;
}
updateBest();

// ---------------- main loop ----------------
let last = performance.now();
let acc = 0;
const STEP = 1 / 60;

// Trackpad & touch: while pushing, the spatula turns to face the way you
// move (like a bulldozer blade), so you rarely need to rotate by hand.
let lastBladeX = 0, lastBladeY = 0;
function autoBlade(w, dt, now) {
  const x = S.input.x, y = S.input.y;
  const vx = x - lastBladeX, vy = y - lastBladeY;
  lastBladeX = x; lastBladeY = y;
  if (!w || w.mode !== 'pill' || S.ctrl === 'mouse' || !S.input.d || S.input.k !== 'sweep') return;
  if (now - manualRotAt < 1500 || dt <= 0) return;
  if (Math.hypot(vx, vy) / dt < 80) return;
  const target = Math.atan2(vy, vx) + Math.PI / 2;
  // The blade is symmetric, so turn the short way (modulo half a turn).
  let d = ((target - S.input.a) % Math.PI + Math.PI * 1.5) % Math.PI - Math.PI / 2;
  S.input.a += d * Math.min(1, dt * 8);
}

// Golf camera: after each putt, once your ball stops, turn to face the next
// part of the course (unless you have turned the camera yourself).
function golfCamera(w, dt) {
  const b = w.balls.get(S.myId);
  if (!b) return;
  const moving = Math.hypot(b.rx - S.golf.lastX, b.ry - S.golf.lastY) > 0.3;
  S.golf.lastX = b.rx; S.golf.lastY = b.ry;
  if (moving) { S.golf.wasMoving = true; return; }
  if (S.golf.wasMoving) { S.golf.wasMoving = false; S.golf.auto = true; }
  if (!S.golf.auto || S.golf.aim) return;
  const target = w.routeYaw(b.rx, b.ry);
  let d = target - S.golf.yaw;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  S.golf.yaw += d * Math.min(1, dt * 3);
  if (Math.abs(d) < 0.01) S.golf.auto = false;
}

function toggleGolfView() {
  S.golf.overview = !S.golf.overview;
  $('btnView').classList.toggle('on', S.golf.overview);
  toast(S.golf.overview ? 'Lihat seluruh lapangan 🗺️' : 'Kamera di belakang bolamu ⛳', 1600);
}

// ---- Babat Rumput: the item bag (cows from gnomes) ----
function renderCowBag(w) {
  const me = w.mowers.get(S.myId);
  if (!me) return;
  const left = w.cowLeft(S.myId);
  const zoom = w.boostLeft(S.myId);
  const parts = [];
  if (zoom > 0) parts.push(`⚡ Ngebut ${Math.ceil(zoom)} dtk`);
  if (left > 0) parts.push(`🐄 Sapi ${Math.ceil(left)} dtk`);
  $('wpActive').textContent = parts.length ? parts.join(' · ') : '🎒 Tas: tabrak kurcaci 🎁';
  const frac = zoom > 0 ? zoom / 5 : left / 20;
  $('wpTimer').style.width = `${Math.max(0, Math.min(100, frac * 100))}%`;
  $('wpTimer').parentElement.hidden = !(zoom > 0 || left > 0);
  const key = 'cow' + me.inv.length;
  if (key === weaponKey) return;
  weaponKey = key;
  const box = $('wpSlots');
  box.textContent = '';
  for (let i = 0; i < 3; i++) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'wp-slot';
    if (i < me.inv.length) {
      b.textContent = '🐄';
      b.title = 'Sapi: bantu motong rumput 20 detik';
      b.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); useWeapon(i); });
    } else {
      b.disabled = true;
      b.textContent = '·';
    }
    box.append(b);
  }
}

// ---- zombie game: crosshair + weapon bag ----
let weaponKey = '';
function useWeapon(slot) {
  const w = S.world;
  if (!w || !w.use) return;
  if (S.mode === 'client') S.net.send({ t: 'use', slot });
  else w.use(S.myId, slot);
}
// ---- Rangkai Bunga ----
function flowerTap(a) {
  if (a < 0) return;
  florist.act(a);
  if (a < ACT.paper) sfx.pop(a % 8);
  else if (a < ACT.ribbon) noise(0.22, 2600, 900, 0.07); // paper rustle
  else if (a < ACT.clear) sweep(420, 900, 0.16, 'sine', 0.05);
  else if (a < ACT.customer) tone(360, 0.08, 'triangle', 0.05);
}

function renderZombieUI(w, now) {
  const on = !!w && w.mode === 'zombie' && S.phase === 'play';
  const bag = !!w && w.mode === 'mow' && S.phase === 'play';
  if (on && !S.cross) S.cross = { x: window.innerWidth / 2, y: window.innerHeight * 0.42 };
  $('weapons').hidden = !(on || bag);
  $('crosshair').hidden = !(on && S.cross && S.hasPointer);
  if (bag) { renderCowBag(w); return; }
  if (!on) return;
  $('crosshair').style.transform = `translate(${S.cross.x}px, ${S.cross.y}px)`;
  $('crosshair').classList.toggle('firing', !!S.input.d);
  // Turns red when a shot would snap onto a zombie (aim assist range).
  let lock = false;
  for (const z of w.zombies.values()) {
    if (z.state !== 2 && Math.hypot(z.rx - S.input.x, z.ry - S.input.y) < (S.input.as ? 70 : 30)) { lock = true; break; }
  }
  $('crosshair').classList.toggle('lock', lock);
  const me = w.players.get(S.myId);
  if (!me) return;
  const left = w.weaponLeft(S.myId);
  const wp = WEAPONS[me.w] || WEAPONS[0];
  $('wpActive').textContent = `${wp.icon} ${wp.name}`;
  $('wpTimer').style.width = me.w ? `${Math.max(0, Math.min(100, left / 20 * 100))}%` : '0%';
  $('wpTimer').parentElement.hidden = !me.w;
  const key = 'z' + me.inv.join(',');
  if (key !== weaponKey) {
    weaponKey = key;
    const box = $('wpSlots');
    box.textContent = '';
    for (let i = 0; i < 3; i++) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'wp-slot';
      const wid = me.inv[i];
      if (wid != null) {
        b.textContent = WEAPONS[wid].icon;
        b.title = `${WEAPONS[wid].name} (20 detik)`;
        b.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); useWeapon(i); });
      } else {
        b.disabled = true;
        b.textContent = '·';
      }
      box.append(b);
    }
  }
}

function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  const w = S.world;

  if (rotDir && (!w || w.mode === 'pill')) { S.input.a += rotDir * 3 * dt; manualRotAt = now; }
  autoBlade(w, dt, now);
  if (rotDir && w && w.mode === 'golf') { S.golf.yaw += rotDir * 1.8 * dt; S.golf.auto = false; }
  if (w && w.mode === 'golf') golfCamera(w, dt);
  if (S.input.a > Math.PI) S.input.a -= Math.PI * 2;
  if (S.input.a < -Math.PI) S.input.a += Math.PI * 2;

  if (w && (S.mode === 'solo' || S.mode === 'host')) {
    const t = w.tool(S.myId);
    t.local = true;
    if (S.hasPointer) {
      S.players.get(S.myId).input = { ...S.input };
      w.setInput(S.myId, S.input);
    }
    acc += dt;
    let steps = 0;
    while (acc >= STEP && steps < 4) {
      if (S.phase === 'play') w.step(STEP);
      acc -= STEP;
      steps++;
    }
    if (steps === 4) acc = 0;
    hostHandleEvents();
    hostCheckClear();
    hostSnapshot(now);
  } else if (w && S.mode === 'client') {
    w.time += S.phase === 'play' ? dt : 0;
    w.clientTick(dt);
    const k = 1 - Math.exp(-dt * 18);
    for (const t of S.remoteTools.values()) {
      if (t.tx == null) continue;
      t.x += (t.tx - t.x) * k;
      t.y += (t.ty - t.y) * k;
      let da = t.ta - t.a;
      while (da > Math.PI) da -= Math.PI * 2;
      while (da < -Math.PI) da += Math.PI * 2;
      t.a += da * k;
    }
    const key = `${Math.round(S.input.x)}|${Math.round(S.input.y)}|${S.input.a.toFixed(2)}|${S.input.k}|${S.input.d}|${S.input.q}|${S.input.gx}|${S.input.gy}|${S.input.as}|${S.input.jx}|${S.input.jy}`;
    if (S.hasPointer && key !== S.lastInputKey && now - S.lastInputSent > INPUT_MS) {
      S.lastInputKey = key;
      S.lastInputSent = now;
      S.net.send({ t: 'in', x: Math.round(S.input.x), y: Math.round(S.input.y), a: +S.input.a.toFixed(3), k: S.input.k, d: S.input.d ? 1 : 0, q: S.input.q | 0, gx: S.input.gx | 0, gy: S.input.gy | 0, as: S.input.as ? 1 : 0, jx: S.input.jx | 0, jy: S.input.jy | 0 });
    }
  }

  if (playersDirty && S.mode) { renderPlayers(); playersDirty = false; }
  updateHud();
  updateInsets();

  // Build the list of hands to draw.
  const tools = [];
  if (w) {
    for (const p of S.players.values()) {
      let src;
      if (p.id === S.myId) src = S.hasPointer ? { x: S.input.x, y: S.input.y, a: S.input.a, kind: S.input.k, down: S.input.d } : null;
      else if (S.mode === 'client') src = S.remoteTools.get(p.id);
      else src = w.tools.get(p.id);
      if (!src || src.x == null || src.seen === 0) {
        // Golf shows every player's ball even before they touch the screen.
        if (w.mode !== 'golf') continue;
        src = { x: null };
      }
      tools.push({ pid: p.id, x: src.x, y: src.y, a: src.a, kind: src.kind, down: src.down, color: p.color, name: p.name, me: p.id === S.myId, bubble: S.bubbles.get(p.id) });
    }
    // Draw my own hand last so it is always on top.
    tools.sort((a, b) => (a.me ? 1 : 0) - (b.me ? 1 : 0));
  }
  S.fx = S.fx.filter((f) => now - f.t0 < 900);
  S.emotes = S.emotes.filter((e) => now - e.t0 < 1600);
  const colors = new Map([...S.players.values()].map((p) => [p.id, p.color]));
  renderer.draw(w, { now, tools, fx: S.fx, emotes: S.emotes, showOwnTag: S.mode !== 'solo', myId: S.myId, colors, golf: S.golf, aim: S.hasPointer ? { x: S.input.x, y: S.input.y, as: S.input.as } : null });
  renderZombieUI(w, now);
  florist.render(w);
  if (cv.style.cursor && (!w || w.mode !== 'flower')) cv.style.cursor = '';
  $('dpad').hidden = !(w && MODES[w.mode].ui.stick && S.phase === 'play');
  requestAnimationFrame(frame);
}

// Keep the table clear of the HUD, the toolbar, the player panel and the
// webcam strip, whatever size the screen is.
function updateInsets() {
  if (!S.mode) return;
  const vw = window.innerWidth, vh = window.innerHeight;
  const hud = $('hud').getBoundingClientRect();
  const bar = $('bar').getBoundingClientRect();
  let top = hud.bottom + 4, bottom = vh - bar.top + 4, left = 8, right = 8;
  const side = $('side');
  if (vw > 900 && !side.hidden) right = vw - side.getBoundingClientRect().left + 8;
  const camBox = $('cams');
  const camTop = vw > 900 ? `${Math.round(hud.bottom + 4)}px` : `${Math.round(hud.bottom + 6)}px`;
  if (camBox.style.top !== camTop) camBox.style.top = camTop;
  if (!camBox.hidden) {
    const r = camBox.getBoundingClientRect();
    if (vw > 900) left = Math.max(left, r.right + 8);
    else top = Math.max(top, r.bottom + 4);
  }
  const order = $('order');
  if (!order.hidden) {
    // The order card sits right under the HUD (and the webcams on phones).
    // On wide screens it stands on the left instead: height makes flowers big.
    const aside = vw - left - right > 640 && vw > vh * 1.15;
    order.classList.toggle('aside', aside);
    const y = `${Math.round(top + 2)}px`, x = aside ? `${Math.round(left)}px` : `${Math.round((left + vw - right) / 2)}px`;
    if (order.style.top !== y) order.style.top = y;
    if (order.style.left !== x) order.style.left = x;
    order.style.maxWidth = `${Math.round(vw - left - right)}px`;
    if (aside) left += order.offsetWidth + 10;
    else top += order.offsetHeight + 6;
  }
  const ins = renderer.inset;
  if (ins.top !== top || ins.bottom !== bottom || ins.left !== left || ins.right !== right) {
    renderer.inset = { top, bottom, left, right };
  }
}

function onResize() {
  renderer.resize();
}
window.addEventListener('resize', onResize);
onResize();
requestAnimationFrame(frame);

// Exposed for automated tests.
window.__pilahpil = { S, PILL_COLORS, MODES, renderer };
