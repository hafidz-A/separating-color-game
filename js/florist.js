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
  const arrows = [document.getElementById('shelfL'), document.getElementById('shelfR')];
  arrows.forEach((b, i) => b.addEventListener('click', () => scene.page(i ? 1 : -1)));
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

  // Where a long name may break on narrow phones: between syllables, only its
  // first word (Cen-de-ra-wa-sih, Kem-bang Sepatu).
  const SYL = /([aiueo](?:ng(?=g)|(?!ny)[b-df-hj-np-tv-z])?)(?=(?:ny|[bcdfgkpt]r|[b-df-hj-np-tv-z])[aiueo])/gi;
  const soft = (label) => label.replace(/^\S{7,}/, (w) => w.replace(SYL, '$1\u00ad'));

  // Tapping a line of the order shows where that thing is.
  function line(pic, label, have, need, dot, find) {
    const it = el('button', 'od-item' + (have >= need ? ' ok' : ''));
    it.type = 'button';
    it.title = 'Tunjukkan tempatnya';
    it.addEventListener('click', () => scene.wink(find));
    if (pic) { const i = el('img'); i.src = pic; i.alt = ''; it.append(i); } else { const i = el('i', 'od-dot'); i.style.background = dot; it.append(i); }
    it.append(el('b', '', have >= need ? '✓' : `${have}/${need}`), el('span', '', soft(label)));
    return it;
  }

  const firstOf = (hue, w) => FLOWERS.findIndex((q, i) => i < w.kinds && q.hue === hue);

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
      ? line(null, `warna ${it.hue}`, r.have[i], it.n, HUES[it.hue], firstOf(it.hue, w))
      : line(T && T.get(it.f), FLOWERS[it.f].name, r.have[i], it.n, HUES[FLOWERS[it.f].hue], it.f)));
    row.append(el('i', 'od-sep'));
    row.append(line(T && T.get(ACT.paper + r.o.paper), `kertas ${PAPERS[r.o.paper].name}`, r.paper ? 1 : 0, 1, PAPERS[r.o.paper].color, ACT.paper + r.o.paper));
    row.append(line(T && T.get(ACT.ribbon + r.o.ribbon), `pita ${RIBBONS[r.o.ribbon].name}`, r.ribbon ? 1 : 0, 1, RIBBONS[r.o.ribbon].color, ACT.ribbon + r.o.ribbon));
    card.append(row);
    if (r.extra.length && !tutorial) card.append(el('p', 'od-extra', `${FLOWERS[p.stems[r.extra[0]]].name} nggak dipesan: ketuk bunganya di buket, atau ↩️`));
  }

  // The tutorial follows the real first order: it always shows the next thing
  // to do, so wrong turns are fine.
  function step(w, p) {
    if (finale) return { text: 'Mantap, pelanggannya senang! 🎉 Makin cepat, makin banyak ⭐', button: 'Siap!', done: true };
    const r = w.check(p);
    if (!r) return { text: 'Ting! 🔔 Pelanggan sedang masuk ke toko…' };
    if (!told) return { n: 1, text: `Ini pesanan ${r.o.name}: bunga dan jumlahnya, kertas, lalu pita.${scene.maxScroll ? ' Bunga lain? Geser raknya 👈👉' : ''}`, button: 'Lanjut' };
    if (r.extra.length) return { n: 2, text: `Ups, ${FLOWERS[p.stems[r.extra[0]]].name} nggak dipesan. Ketuk bunga itu di buket untuk mengembalikannya.`, act: ACT.remove + r.extra[0] };
    const k = r.o.items.findIndex((it, i) => r.have[i] < it.n);
    if (k >= 0) {
      const it = r.o.items[k];
      const f = it.f ?? firstOf(it.hue, w);
      return { n: 2, text: it.hue ? `Yang ini bebas, asal warna ${it.hue}, misalnya ${FLOWERS[f].name}. Butuh ${it.n - r.have[k]} lagi.` : `Ketuk ember ${FLOWERS[f].name}, butuh ${it.n - r.have[k]} tangkai lagi.`, act: f };
    }
    if (!r.paper) return { n: 3, text: `Bunganya lengkap! Sekarang bungkus: ketuk kertas ${PAPERS[r.o.paper].name} di kiri.`, act: ACT.paper + r.o.paper };
    if (!r.ribbon) return { n: 4, text: `Terakhir, ikat dengan pita ${RIBBONS[r.o.ribbon].name} di kanan.`, act: ACT.ribbon + r.o.ribbon };
    return { n: 5, text: 'Cantik banget! Tekan 💐 Serahkan.', give: true };
  }

  let shown = '';
  function renderCoach(w, p) {
    const st = tutorial ? step(w, p) : null;
    scene.point = st && st.act != null ? st.act : -1;
    // Bring the bucket into view, again when the shelf was laid out anew.
    const want = scene.point >= 0 && scene.point < ACT.paper ? `${scene.point}|${scene.cols}|${scene.rows}` : '';
    if (want !== shown) { shown = want; if (want) scene.show(scene.point); }
    const k = st ? st.text : '';
    if (k !== coachKey) {
      coachKey = k;
      coach.textContent = '';
      coach.hidden = !st;
      box.classList.toggle('teaching', !!st);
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
          const b = el('button', 'co-skip', 'Lewati');
          b.type = 'button';
          b.addEventListener('click', () => endTutorial(true));
          bs.append(b);
        }
        coach.append(bs);
      }
    }
    // the pointing hand
    let at = null;
    if (st && st.act != null && scene.shelf) at = scene.pointAt(st.act);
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
      if (!on) { hand.hidden = true; for (const b of arrows) b.hidden = true; if (w !== served) { served = w; key = ''; } return; }
      const p = me();
      renderCard(w, p);
      renderCoach(w, p);
      const mid = scene.shelf ? scene.shelfAt() : null; // not drawn yet: no arrows
      arrows.forEach((b, i) => {
        const more = !!mid && (i ? scene.goal < scene.maxScroll - 1 : scene.goal > 1);
        if (b.hidden === more) b.hidden = !more;
        if (more) { b.style.top = `${mid.y}px`; b.style.left = `${i ? mid.right - 44 : mid.left}px`; }
      });
      buttons.undo.disabled = !p.stems.length;
      buttons.clear.disabled = !p.stems.length && p.paper < 0 && p.ribbon < 0;
      const r = w.check(p);
      buttons.give.classList.toggle('ready', !!r && r.ok);
    },
  };
}
