// The order card, the tutorial and the buttons of "Rangkai Bunga".
import { ACT, FLOWERS, HUES, PAPERS, RIBBONS } from './modes/flower.js';

const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};

// `send(action)` performs an action for this player; `store` remembers that
// the tutorial was finished or skipped.
export function makeFlorist({ S, scene, send, store, toast }) {
  const box = document.getElementById('order'), hand = document.getElementById('coachHand');
  const buttons = { undo: document.getElementById('flUndo'), clear: document.getElementById('flClear'), give: document.getElementById('flGive') };
  let key = '', coachKey = '', told = false; // told: the player has read the first tutorial card
  let tutorial = !store.get('flowerTutorial', false), served = null, finale = 0;

  const card = el('div', 'od-card'), coach = el('div', 'coach');
  coach.hidden = true;
  box.append(card, coach);

  function endTutorial(skipped) {
    tutorial = false;
    finale = 0;
    store.set('flowerTutorial', true);
    if (skipped) toast('Tutorial dilewati. Tekan ❓ di kartu pesanan kalau mau lihat lagi', 2600);
  }
  function startTutorial() { tutorial = true; told = false; finale = 0; coachKey = ''; }

  const me = () => S.world && S.world.florists && S.world.florists.get(S.myId);

  function act(a) {
    const w = S.world, p = me();
    if (!p || S.phase !== 'play') return;
    if (a === ACT.give || (a >= ACT.customer && a - ACT.customer === p.target)) {
      // Tapping your own customer hands the bouquet over, too.
      const why = w.problem(S.myId);
      if (a !== ACT.give && why) return;
      if (why) toast(why, 2600);
      a = ACT.give;
    }
    send(a);
  }
  buttons.undo.addEventListener('click', () => { const p = me(); if (p && p.stems.length) act(ACT.remove + p.stems.length - 1); });
  buttons.clear.addEventListener('click', () => act(ACT.clear));
  buttons.give.addEventListener('click', () => act(ACT.give));

  function line(pic, label, have, need, dot) {
    const it = el('div', 'od-item' + (have >= need ? ' ok' : ''));
    if (pic) { const i = el('img'); i.src = pic; i.alt = ''; it.append(i); } else { const i = el('i', 'od-dot'); i.style.background = dot; it.append(i); }
    it.append(el('b', '', have >= need ? '✓' : `${have}/${need}`), el('span', '', label.replace('Cenderawasih', 'Cendera\u00adwasih').replace('Ranunkulus', 'Ranun\u00adkulus')));
    return it;
  }

  function renderCard(w, p) {
    const r = w.check(p), T = scene.thumbs;
    const stars = r ? w.stars(r.c) : 0;
    const open = w.waiting();
    const k = JSON.stringify([w.n, r && r.c.id, stars, r && r.have, r && r.extra.length, p.paper, p.ribbon, !!T, open.map((c) => c.id), [...w.florists.values()].map((f) => f.target), tutorial]);
    if (k === key) return;
    key = k;
    card.textContent = '';
    if (!r) { card.append(el('p', 'od-wait', w.doneAt ? 'Semua pelanggan senang! 🎉' : 'Pelanggan berikutnya sebentar lagi datang… 🔔')); return; }
    const head = el('div', 'od-head');
    const who = el('div', 'od-who');
    if (open.length > 1) {
      for (const c of open) {
        const b = el('button', 'od-tab' + (c.id === p.target ? ' on' : ''), w.order(c.id).name);
        b.type = 'button';
        for (const f of w.florists.values()) {
          if (f.target !== c.id || f.pid === S.myId || !S.players.get(f.pid)) continue;
          const d = el('i'); d.style.background = S.players.get(f.pid).color; b.append(d);
        }
        b.addEventListener('click', () => act(ACT.customer + c.id));
        who.append(b);
      }
    } else who.append(el('b', '', r.o.name));
    const help = el('button', 'od-help', '❓');
    help.type = 'button';
    help.title = 'Lihat tutorial';
    help.addEventListener('click', startTutorial);
    head.append(who, el('span', 'od-stars', '⭐'.repeat(stars)), help);
    card.append(head, el('p', 'od-why', `“${r.o.why}”`));
    const row = el('div', 'od-row');
    r.o.items.forEach((it, i) => row.append(it.hue
      ? line(null, `warna ${it.hue}`, r.have[i], it.n, HUES[it.hue])
      : line(T && T.get(it.f), FLOWERS[it.f].name, r.have[i], it.n, HUES[FLOWERS[it.f].hue])));
    row.append(el('i', 'od-sep'));
    row.append(line(T && T.get(ACT.paper + r.o.paper), `kertas ${PAPERS[r.o.paper].name}`, r.paper ? 1 : 0, 1, PAPERS[r.o.paper].color));
    row.append(line(T && T.get(ACT.ribbon + r.o.ribbon), `pita ${RIBBONS[r.o.ribbon].name}`, r.ribbon ? 1 : 0, 1, RIBBONS[r.o.ribbon].color));
    card.append(row);
    if (r.extra.length && !tutorial) card.append(el('p', 'od-extra', `${FLOWERS[p.stems[r.extra[0]]].name} nggak dipesan: ketuk bunganya di buket, atau ↩️`));
  }

  // The tutorial follows the real first order: it always shows the next thing
  // to do, so wrong turns are fine.
  function step(w, p) {
    if (finale) return { text: 'Mantap, pelanggannya senang! 🎉 Makin cepat, makin banyak ⭐', button: 'Siap!', done: true };
    const r = w.check(p);
    if (!r) return { text: 'Ting! 🔔 Pelanggan sedang masuk ke toko…' };
    if (!told) return { n: 1, text: `Ini ${r.o.name}, pelangganmu. Kartu di atas = pesanannya: bunga apa, berapa tangkai, kertas, dan pita.`, button: 'Lanjut' };
    if (r.extra.length) return { n: 2, text: `Ups, ${FLOWERS[p.stems[r.extra[0]]].name} nggak dipesan. Ketuk bunga itu di buket untuk mengembalikannya.`, act: ACT.remove + r.extra[0] };
    const k = r.o.items.findIndex((it, i) => r.have[i] < it.n);
    if (k >= 0) {
      const it = r.o.items[k];
      const f = it.f ?? FLOWERS.findIndex((q, i) => i < w.kinds && q.hue === it.hue);
      return { n: 2, text: it.hue ? `Yang ini bebas, asal warna ${it.hue}, misalnya ${FLOWERS[f].name}. Butuh ${it.n - r.have[k]} lagi.` : `Ketuk ember ${FLOWERS[f].name}, butuh ${it.n - r.have[k]} tangkai lagi.`, act: f };
    }
    if (!r.paper) return { n: 3, text: `Bunganya lengkap! Sekarang bungkus: ketuk kertas ${PAPERS[r.o.paper].name} di kiri.`, act: ACT.paper + r.o.paper };
    if (!r.ribbon) return { n: 4, text: `Terakhir, ikat dengan pita ${RIBBONS[r.o.ribbon].name} di kanan.`, act: ACT.ribbon + r.o.ribbon };
    return { n: 5, text: 'Cantik banget! Tekan 💐 Serahkan.', give: true };
  }

  function renderCoach(w, p) {
    const st = tutorial ? step(w, p) : null;
    scene.point = st && st.act != null ? st.act : -1;
    const k = st ? st.text : '';
    if (k !== coachKey) {
      coachKey = k;
      coach.textContent = '';
      coach.hidden = !st;
      if (st) {
        coach.append(el('span', 'co-n', st.n ? `${st.n}/5` : '👩‍🌾'), el('p', '', st.text));
        const bs = el('div', 'co-b');
        if (st.button) {
          const b = el('button', 'co-next', st.button);
          b.type = 'button';
          b.addEventListener('click', () => { if (st.done) endTutorial(false); else { told = true; coachKey = ''; } });
          bs.append(b);
        }
        if (!st.done) {
          const b = el('button', 'co-skip', 'Lewati tutorial');
          b.type = 'button';
          b.addEventListener('click', () => endTutorial(true));
          bs.append(b);
        }
        coach.append(bs);
      }
    }
    // the pointing hand
    let at = null;
    if (st && st.act != null) at = scene.pointAt(st.act);
    else if (st && st.give) { const r = buttons.give.getBoundingClientRect(); at = { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
    hand.hidden = !at;
    if (at) hand.style.transform = `translate(${Math.round(at.x)}px, ${Math.round(at.y)}px)`;
  }

  return {
    act,
    // Events come from the host, for everyone.
    onPoint(ev) { if (ev.by === S.myId && tutorial && told) { finale = 1; } },
    render(w) {
      const on = !!w && w.mode === 'flower' && S.phase === 'play' && !!me();
      if (box.hidden === on) box.hidden = !on;
      for (const b of Object.values(buttons)) if (b.hidden === on) b.hidden = !on;
      if (!on) { hand.hidden = true; if (w !== served) { served = w; key = ''; } return; }
      const p = me();
      renderCard(w, p);
      renderCoach(w, p);
      buttons.undo.disabled = !p.stems.length;
      buttons.clear.disabled = !p.stems.length && p.paper < 0 && p.ribbon < 0;
      const r = w.check(p);
      buttons.give.classList.toggle('ready', !!r && r.ok);
    },
  };
}
