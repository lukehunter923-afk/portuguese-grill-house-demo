/* The Portuguese Grill House, concept by Hunter Alfonso: order list, menu sections, combo builder, trays and scrolling. */
(() => {
  'use strict';
  const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const root = document.documentElement, motion = root.classList.contains('motion'), hover = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const money = (n) => `$${n % 1 ? n.toFixed(2) : n}`, lim = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), part = (p, a, b) => { const t = lim((p - a) / (b - a)); return t * t * (3 - 2 * t); }, wait = (ms) => new Promise((r) => setTimeout(r, ms));
  let lenis = null; const hold = (on) => { root.classList.toggle('locked', on); if (lenis) lenis[on ? 'stop' : 'start'](); };

  /* ---------- the list: tap prices, then call it in ---------- */
  const list = new Map(), bar = $('[data-bar]'), dock = $('[data-dock]'), sheet = $('[data-sheet]'), rows = $('[data-rows]'), live = $('[data-live]');
  const count = () => [...list.values()].reduce((n, x) => n + x.n, 0), total = () => [...list.values()].reduce((n, x) => n + x.n * x.p, 0), asText = () => [...list].map(([k, x]) => `${x.n} x ${k}`).join('\n');
  function show() {
    const n = count(); dock.classList.toggle('has', n > 0); bar.inert = !n; $('[data-bar-say]').textContent = `${n} ${n === 1 ? 'item' : 'items'}, ${money(total())}`;
    rows.replaceChildren(...[...list].map(([k, x]) => { const li = document.createElement('li'); li.innerHTML = `<span class="r-name"></span><span class="r-num"><button type="button" data-less aria-label="One less">−</button><b>${x.n}</b><button type="button" data-more aria-label="One more">+</button></span><span class="r-cost">${money(x.n * x.p)}</span>`; $('.r-name', li).textContent = k; li.dataset.key = k; return li; }));
    $('[data-total]').textContent = money(total()); $('[data-some]').hidden = !n; $('[data-none]').hidden = !!n;
    $$('[data-add]').forEach((b) => { const x = list.get(b.dataset.add); b.classList.toggle('in', !!x); if (x) b.dataset.n = x.n; else delete b.dataset.n; });
  }
  function add(k, p, by = 1) { const x = list.get(k) || { n: 0, p }; x.n += by; if (x.n > 0) list.set(k, x); else list.delete(k); show(); if (by > 0) { live.textContent = `Added ${k}`; bar.classList.remove('bump'); void bar.offsetWidth; bar.classList.add('bump'); } }
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-add]'); if (b) add(b.dataset.add, +b.dataset.p); });
  rows.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; const k = b.closest('li').dataset.key, less = 'less' in b.dataset; add(k, 0, less ? -1 : 1); const li = $$('li', rows).find((r) => r.dataset.key === k); if (li) $(less ? '[data-less]' : '[data-more]', li).focus(); else $('[data-shut]').focus(); });
  $('[data-open]').addEventListener('click', () => { sheet.showModal(); hold(true); }); sheet.addEventListener('close', () => hold(false));
  sheet.addEventListener('click', (e) => { if (e.target === sheet || e.target.closest('[data-shut]')) sheet.close(); });
  $('[data-copy]').addEventListener('click', async (e) => { const b = e.currentTarget; try { await navigator.clipboard.writeText(asText()); b.textContent = 'Copied'; } catch (x) { b.textContent = 'Could not copy'; } setTimeout(() => { b.textContent = 'Copy the list'; }, 2200); });
  show();

  /* ---------- the menu: one section open at a time, and the whole page takes its colour ---------- */
  const menu = $('[data-menu]'), cats = $$('[data-cat]'), splash = $('[data-splash]'), turn = $('[data-turn]'), beside = matchMedia('(min-width: 901px)'); let pic = '', pour = null;
  const src = (p) => `img/${p}.webp`;
  function serve(p, cut) { // the plate in the middle: the old one spins off, the new one spins in
    if (!beside.matches || p === pic) return; pic = p; const im = new Image(); im.src = src(p); im.alt = ''; im.className = cut ? 'cut' : '';
    (im.decode ? im.decode().catch(() => {}) : Promise.resolve()).then(() => { if (pic !== p) return; $$('img', turn).forEach((o) => { if (!motion) return o.remove(); if (o.dataset.off) return; o.dataset.off = 1; o.animate([{ transform: 'none', opacity: 1 }, { transform: 'translate3d(0,-14%,0) rotate(70deg) scale(.72)', opacity: 0 }], { duration: 420, easing: 'cubic-bezier(.5,0,.8,.4)', fill: 'forwards' }).finished.then(() => o.remove(), () => o.remove()); }); turn.append(im); if (motion) im.animate([{ transform: 'translate3d(0,30%,0) rotate(-95deg) scale(.6)', opacity: 0 }, { opacity: 1, offset: .35 }, { transform: 'none', opacity: 1 }], { duration: 820, easing: 'cubic-bezier(.16,1,.3,1)' }); });
  }
  function colour(c, from) {
    const bg = c.dataset.bg, done = () => { menu.style.setProperty('--bg', bg); splash.style.visibility = 'hidden'; pour = null; }; root.style.setProperty('--now', bg); menu.style.setProperty('--ink', c.dataset.ink); if (window.Fire) window.Fire.setMenu(bg);
    if (pour) pour.finish(); if (!motion || !from) return done(); const r = menu.getBoundingClientRect(), b = from.getBoundingClientRect(), x = b.left - r.left + Math.min(b.width, 120) / 2, y = b.top - r.top + b.height / 2, far = Math.hypot(Math.max(x, r.width - x), Math.max(y, r.height - y));
    splash.style.background = bg; splash.style.visibility = 'visible'; pour = splash.animate([{ clipPath: `circle(0px at ${x}px ${y}px)` }, { clipPath: `circle(${far}px at ${x}px ${y}px)` }], { duration: 760, easing: 'cubic-bezier(.3,.7,.2,1)' }); pour.onfinish = done;
  }
  function openCat(c, tapped) {
    const was = c.classList.contains('open'), b = $('button', c); if (was && beside.matches) return; const top = b.getBoundingClientRect().top;
    cats.forEach((x) => { const on = x === c && !was; x.classList.toggle('open', on); $('h3 button', x).setAttribute('aria-expanded', on); });
    if (!beside.matches) { const d = b.getBoundingClientRect().top - top; if (Math.abs(d) > 1) { const y = scrollY + d; if (lenis) lenis.scrollTo(y, { immediate: true, force: true }); else scrollTo({ top: y, behavior: 'instant' }); } }
    if (was) return; serve(c.dataset.pic, 'cut' in c.dataset); colour(c, tapped ? b : null);
  }
  cats.forEach((c) => { $('h3 button', c).addEventListener('click', () => openCat(c, true)); const home = () => serve(c.dataset.pic, 'cut' in c.dataset); $$('.items li', c).forEach((li) => { const go = () => { if (li.dataset.pic) serve(li.dataset.pic, 'cut' in li.dataset); }; li.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') go(); }); li.addEventListener('focusin', go); }); $('.items', c).addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && c.classList.contains('open')) home(); }); });
  const first = cats[0]; menu.style.setProperty('--bg', first.dataset.bg); menu.style.setProperty('--ink', first.dataset.ink); root.style.setProperty('--now', first.dataset.bg); serve(first.dataset.pic, 'cut' in first.dataset);
  beside.addEventListener('change', () => { const c = cats.find((x) => x.classList.contains('open')) || first; if (!c.classList.contains('open')) openCat(c); pic = ''; $$('img', turn).forEach((i) => i.remove()); serve(c.dataset.pic, 'cut' in c.dataset); });

  /* ---------- build your combo: one main, two sides ---------- */
  const form = $('[data-build]'), dishes = Object.fromEntries($$('[data-dish]').map((d) => [d.dataset.dish, d])), sideOrder = $$('[name="side"]:checked', form).map((x) => x.value);
  const low = (s) => (!s || /^(Parisienne|BBQ|Bife)/.test(s) ? s : s[0].toLowerCase() + s.slice(1));
  function put(dish, to, alt) { const im = $('img', dish); if ((dish.dataset.want || im.getAttribute('src')) === to) return; dish.dataset.want = to; const next = new Image(); next.src = to; const swap = () => { if (dish.dataset.want !== to) return; /* a newer choice came in while this photo was loading */ im.src = to; im.alt = alt; if (motion) im.animate([{ transform: 'rotate(-60deg) scale(.7)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 620, easing: 'cubic-bezier(.16,1,.3,1)' }); }; (next.decode ? next.decode() : Promise.resolve()).then(swap, swap); }
  function combo(first) {
    const m = $('[name="main"]:checked', form); if (!first) put(dishes.main, m.dataset.img, m.value); sideOrder.forEach((v, i) => { const s = $$('[name="side"]', form).find((x) => x.value === v); if (!first) put(dishes[`side${i + 1}`], s.dataset.img, s.value); });
    const ok = sideOrder.length === 2, b = $('[data-combo-add]'); $('[data-combo-say]').textContent = ok ? `${m.value} with ${low(sideOrder[0])} and ${low(sideOrder[1])}` : `${m.value}. Pick ${2 - sideOrder.length === 1 ? 'one more side' : 'two sides'}.`; $('[data-combo-price]').textContent = money(+m.dataset.p); b.disabled = !ok; dishes.side2.classList.toggle('gone', sideOrder.length < 2); dishes.side1.classList.toggle('gone', !sideOrder.length); b.dataset.add = `${m.value} combo, ${low(sideOrder[0] || '')} and ${low(sideOrder[1] || '')}`; b.dataset.p = m.dataset.p; b.classList.toggle('in', list.has(b.dataset.add));
  }
  form.addEventListener('change', (e) => { const x = e.target; if (x.name === 'side') { if (x.checked) { if (sideOrder.length === 2) { const out = sideOrder.shift(); $$('[name="side"]', form).find((s) => s.value === out).checked = false; } sideOrder.push(x.value); } else sideOrder.splice(sideOrder.indexOf(x.value), 1); } combo(); });
  form.addEventListener('submit', (e) => e.preventDefault()); combo(true);

  /* ---------- catering trays, today's hours, the hot counter video ---------- */
  const trays = $('[data-trays]'); trays.addEventListener('change', () => { const i = +$('[name="tray"]:checked', trays).value; $$('[data-t]', trays).forEach((el) => { el.textContent = `$${el.dataset.t.split(',')[i]}`; }); });
  const day = new Intl.DateTimeFormat('en-CA', { weekday: 'short', timeZone: 'America/Toronto' }).format(new Date()).replace('.', ''), today = $(`[data-days~="${day}"]`); if (today) today.classList.add('today');
  const counter = $('[data-counter]'), grill = $('[data-grill]');
  if (motion) new IntersectionObserver((en) => en.forEach((x) => { if (x.isIntersecting) counter.play().catch(() => { counter.controls = true; }); else counter.pause(); }), { rootMargin: '20% 0px' }).observe(counter); else counter.controls = true;
  const plain = () => { grill.controls = true; grill.classList.add('plain'); }; if (!root.classList.contains('gl')) plain(); addEventListener('fire-off', plain);
  window.Site = { list, motion, combo, openCat, cats, get lenis() { return lenis; } };

  /* ---------- moving around ---------- */
  const veil = $('[data-veil]'), spots = $$('.dock a[href^="#"]'), secs = spots.map((a) => $(a.hash)); let at = null;
  const mark = () => { if (veil.classList.contains('warm')) return; const y = innerHeight * .5, i = secs.reduce((n, s, k) => (s.getBoundingClientRect().top < y ? k : n), -1); if (i === at) return; at = i; spots.forEach((a, k) => (k === i ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'))); };
  addEventListener('scroll', mark, { passive: true }); mark();
  document.addEventListener('click', async (e) => {
    const a = e.target.closest('a[href^="#"]'); if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return; const goal = document.getElementById(a.hash.slice(1)); if (!goal) return; e.preventDefault(); history.pushState(null, '', a.hash); const y = () => (goal.id === 'top' ? 0 : goal.getBoundingClientRect().top + scrollY + (goal.id === 'menu' ? 1 : 0));
    if (!motion) scrollTo({ top: y(), behavior: 'instant' });
    else if (Math.abs(y() - scrollY) > innerHeight * 2.2) { veil.style.background = goal.id === 'top' ? '#E6E7E0' : getComputedStyle(goal).backgroundColor; veil.classList.add('on'); await wait(330); if (lenis) lenis.scrollTo(y(), { immediate: true, force: true }); else scrollTo({ top: y(), behavior: 'instant' }); glide = null; await wait(110); veil.classList.remove('on'); }
    else if (lenis) lenis.scrollTo(y(), { duration: 1.1, easing: (t) => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2) }); else scrollTo({ top: y(), behavior: 'smooth' });
    if (goal.id !== 'top') { goal.tabIndex = -1; goal.focus({ preventScroll: true }); }
  });
  let glide = null; if (!motion) return;

  /* =======================================================
     From here on, only when animation is welcome. One loop drives everything.
     ======================================================= */
  if (window.Lenis && hover) lenis = new Lenis({ autoRaf: false, lerp: .11, wheelMultiplier: 1, prevent: (n) => !!n.closest && !!n.closest('dialog') });
  const stage = $('[data-stage]'), pin = $('.pin'), openSay = $('.hero'), filmSay = $('[data-film-say]'), says = $$('[data-dish-say]'), still = new Map();
  const set = (el, o, y = 0, x = 0) => { const k = `${o.toFixed(3)} ${y.toFixed(1)} ${x.toFixed(1)}`; if (still.get(el) === k) return; still.set(el, k); el.style.opacity = o; el.style.visibility = o < .01 ? 'hidden' : 'visible'; el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`; };
  let H = 1, top = 0; const measure = () => { H = pin.offsetHeight || 1; top = stage.offsetTop; if (window.Fire && root.classList.contains('gl')) stage.style.height = `${(window.Fire.END + 1) * H}px`; else stage.style.height = ''; };
  measure(); addEventListener('resize', () => { measure(); mark(); }); addEventListener('load', measure); addEventListener('fire-off', () => { measure(); [openSay, filmSay, ...says].forEach((el) => { el.style.cssText = el.style.cssText.replace(/(opacity|visibility|transform):[^;]*;?/g, ''); }); });
  function words(s) { // the text that goes with each moment of the opening
    const F = window.Fire; set(openSay, 1 - part(s, .12, F.HOLE[0] + .15), -s * 90); const f0 = F.HOLE[0] + (F.HOLE[1] - F.HOLE[0]) * .62, f1 = F.DISH[0].at[0]; set(filmSay, part(s, f0, f0 + .25) * (1 - part(s, f1 - .12, f1 + .12)), (1 - part(s, f0, f0 + .3)) * 30);
    says.forEach((el, i) => { const a = F.DISH[i].at[1] - .16, b = F.DISH[i + 1].at[0], o = part(s, a, a + .22) * (1 - part(s, b - .02, b + .16)); if (o < .01 && still.get(el) === '0') return; const d = (1 - part(s, a, a + .26)) * 46; set(el, o, 0); if (o < .01) { still.set(el, '0'); return; } el.style.setProperty('--d', `${d.toFixed(1)}px`); });
  }
  let last = performance.now(), prev = -1;
  const tick = (now) => {
    const ms = Math.min(250, now - last); last = now; if (lenis) lenis.raf(now); const y = scrollY; glide = glide === null || lenis || Math.abs(y - glide) > H * 1.5 ? y : Math.abs(y - glide) < .3 ? y : glide + (y - glide) * (1 - Math.exp(-ms / 70)); // on touch screens, ease between scroll steps
    if (window.Fire && window.Fire.on && root.classList.contains('gl')) { const s = (glide - top) / H, moved = Math.abs(glide - prev) > .05; if (moved && s < window.Fire.END + 1.1) words(Math.max(0, s)); window.Fire.frame(now, ms, s, moved); prev = glide; }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  // walk through every part of the page once behind the dark cover, so nothing has to be prepared while someone scrolls
  const jump = (y) => (lenis ? lenis.scrollTo(y, { immediate: true, force: true }) : scrollTo({ top: y, behavior: 'instant' })), frames = (n) => new Promise((r) => { const f = () => (n-- ? requestAnimationFrame(f) : r()); f(); });
  const seen = () => (document.hidden ? new Promise((r) => { const f = () => { if (!document.hidden) { document.removeEventListener('visibilitychange', f); r(); } }; document.addEventListener('visibilitychange', f); }) : Promise.resolve()); // opened in a background tab: wait until someone looks
  async function warmUp() {
    await seen(); await frames(1); history.scrollRestoration = 'manual'; const F = window.Fire, back = scrollY, t0 = performance.now(); measure(); veil.classList.add('warm'); const stops = [.08, (F.HOLE[1] + F.DISH[0].at[0]) / 2, F.DISH[0].at[1] + .1, F.DISH[1].at[1] + .1].map((s) => () => top + s * H).concat(['.menu-s', '.build', '.eat', '.cater', '.words', '.visit'].map((q) => () => $(q).getBoundingClientRect().top + scrollY));
    for (const y of stops) { if (performance.now() - t0 > 1600) break; jump(y()); await frames(3); if (y === stops[1]) for (let i = 0; i < 90 && !F.film && performance.now() - t0 < 900; i++) await frames(1); }
    jump(back); glide = null; await frames(2); F.light(); await wait(120); veil.classList.remove('warm'); history.scrollRestoration = 'auto'; mark(); dispatchEvent(new Event('page-lit'));
  }
  if (window.Fire && window.Fire.on) warmUp(); else addEventListener('fire-on', warmUp, { once: true });
  (async () => { for (let n = 0; n < 9; n++) { await wait(1000); await seen(); await frames(1); } if (root.classList.contains('gl') && !root.classList.contains('lit')) { root.classList.remove('gl'); dispatchEvent(new Event('fire-off')); } })(); // if the fire has not lit by now, show the photo version
  const ready = new IntersectionObserver((en) => en.forEach((x) => { if (x.isIntersecting) { ready.unobserve(x.target); x.target.loading = 'eager'; if (x.target.decode) x.target.decode().catch(() => {}); } }), { rootMargin: '150% 0px' }); $$('.build img').forEach((im) => ready.observe(im));
  addEventListener('page-lit', async () => { await wait(2200); for (const p of new Set([...cats.map((c) => c.dataset.pic), ...$$('.cat.open li[data-pic]').map((l) => l.dataset.pic)])) { if (!beside.matches) break; const im = new Image(); im.src = src(p); await (im.decode ? im.decode().catch(() => {}) : 0); await wait(80); } }, { once: true });
})();
