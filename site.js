import { startBar } from './bar.js';
import { LIFTERS } from './lifters.js';

// ---- Edit this timetable for the gym. Types: strength, engine, class, dayone ----
const WEEK = {
  Mon: [['6:00 am', 'Strength', 'strength'], ['7:30 am', 'Morning class', 'class'], ['6:00 pm', 'Engine', 'engine'], ['7:30 pm', 'Day one', 'dayone']],
  Tue: [['6:00 am', 'Engine', 'engine'], ['7:30 am', 'Morning class', 'class'], ['6:30 pm', 'Evening class', 'class']],
  Wed: [['6:00 am', 'Strength', 'strength'], ['7:30 am', 'Morning class', 'class'], ['6:00 pm', 'Engine', 'engine'], ['7:30 pm', 'Day one', 'dayone']],
  Thu: [['6:00 am', 'Engine', 'engine'], ['7:30 am', 'Morning class', 'class'], ['6:30 pm', 'Evening class', 'class']],
  Fri: [['6:00 am', 'Strength', 'strength'], ['7:30 am', 'Morning class', 'class'], ['6:00 pm', 'Heavy Friday', 'strength']],
  Sat: [['7:00 am', 'Big Saturday class', 'class'], ['9:00 am', 'Day one', 'dayone']],
  Sun: [['8:00 am', 'Open gym', 'strength']],
};
const TINT = { strength: 'var(--red)', engine: 'var(--blue)', class: 'var(--yellow)', dayone: 'var(--green)' };
const SCENES = { chalk: ['#f1eee8', '#141314'], red: ['#cf1b2b', '#fff'], blue: ['#134bb0', '#fff'], yellow: ['#f6b900', '#141314'], green: ['#0b7443', '#fff'], ink: ['#141314', '#fff'] };

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
document.documentElement.classList.add('js');

// Gym details come from the dashboard. If it is not running, the text already in the page stays.
let site = { name: 'Iron Yard Gym', phone: '' }, bar;
fetch('/api/site').then(r => r.ok ? r.json() : Promise.reject()).then(s => {
  site = s; document.title = s.name;
  $$('[data-name]').forEach(e => e.textContent = s.name);
  $('[data-address]').textContent = s.address; $('[data-hours]').textContent = s.hours;
  for (const p of s.prices) $(`[data-fee="${p.months}"]`).textContent = '₹' + p.fee.toLocaleString('en-IN');
  if (s.phone) { $('#chat').hidden = false; $('#chat a').href = `https://wa.me/${s.phone}?text=${encodeURIComponent('Hi, I would like a free trial.')}`; }
  bar?.name(s.name); fit();
}).catch(() => {});

// Poster type: make each big word as wide as the screen allows.
function fit() {
  const w = document.documentElement.clientWidth, gut = parseFloat(getComputedStyle($('.hero')).paddingLeft) * 2;
  for (const e of $$('.big, footer .fit')) {
    e.style.fontSize = '100px';
    const width = (e.querySelector('span') || e).getBoundingClientRect().width / (100) || 1;
    e.style.fontSize = Math.min((w - gut) / width, e.classList.contains('big') ? innerHeight * .68 : 1e4) + 'px';
  }
}
document.fonts.ready.then(fit); fit();

// Colour changes spread out from the bar like a dropped plate.
let scene = 'chalk', spread;
function paint(next) {
  if (next === scene) return;
  const [bg, fg] = SCENES[next], w = $('#wipe'), b = document.body;
  spread?.cancel(); b.style.background = SCENES[scene][0]; scene = next;
  b.style.setProperty('--fg', fg); b.style.setProperty('--bg', bg); $('meta[name=theme-color]').content = bg;
  if (calm) { b.style.background = bg; return; }
  w.style.background = bg; w.style.visibility = 'visible';
  const at = innerWidth > 760 ? '66% 48%' : '55% 50%';
  spread = w.animate({ clipPath: [`circle(0 at ${at})`, `circle(150% at ${at})`] }, { duration: 650, easing: 'cubic-bezier(.3,.7,.2,1)' });
  spread.onfinish = () => { b.style.background = bg; w.style.visibility = 'hidden'; };
}

const steps = $$('.step'), lift = $('#lift'), kg = $('#kg'), num = $('#kg b');
let shown = 160, goal = 160, active = null;
function read() {
  const mid = innerHeight * .55, top = e => e.getBoundingClientRect().top;
  const step = steps.findLast(s => top(s) < mid), inLift = top(lift) < mid;
  const now = inLift ? null : step || null;
  if (now !== active) { active?.classList.remove('on', 'loaded'); active = now; now?.classList.add('on'); }
  const past = top(lift) + lift.offsetHeight < 100;
  if (!past) paint(inLift ? 'ink' : now ? now.dataset.scene : 'chalk');
  else { const s = $$('.flat').findLast(e => top(e) < 60); const n = s && ['chalk', 'ink', 'yellow', 'red'].find(c => s.classList.contains(c)); if (n) paint(n); }
  $('header').classList.toggle('solid', past);
  const plates = now ? Number(now.dataset.plates) : 4;
  goal = now ? Number(now.dataset.kg) : 160;
  kg.classList.toggle('on', !!now);
  bar?.set({ floor: $('#who').getBoundingClientRect().top - 26 - (innerWidth < 761 || innerWidth < innerHeight ? innerWidth * .14 : 0) + Math.max(0, -(top(lift) + lift.offsetHeight - innerHeight)), mode: inLift ? 'lift' : now ? 'step' : 'hero', step: now ? steps.indexOf(now) : 0, plates, up: Math.max(0, -(top(lift) + lift.offsetHeight - innerHeight)) });
  if (!bar && now) landed();
}
const landed = () => { if (active && Number(active.dataset.plates)) active.classList.add('loaded'); };
addEventListener('scroll', read, { passive: true });
addEventListener('resize', () => { fit(); read(); });
setInterval(() => { if (shown !== goal) { shown += Math.sign(goal - shown) * Math.min(5, Math.abs(goal - shown)); num.textContent = shown; } }, 40);
// Tabbing to a link inside a step brings that step on screen.
$('#training').addEventListener('focusin', e => { const s = e.target.closest('.step'); if (s && !s.classList.contains('on')) scrollTo({ top: s.offsetTop, behavior: 'instant' }); });

try { bar = startBar($('#bar'), { calm, onLand: landed }); } catch (e) { console.warn('3D bar is off:', e.message); $('#bar').remove(); }
read();

// Hold to lift
{
  const btn = $('#hold'), HOLD = 2300, who = $('#who'); let from = 0, raf, at = 0;
  const say = (cls, head, text) => { lift.classList.remove('good', 'bad'); if (cls) lift.classList.add(cls); $('#call').textContent = head; $('#verdict').textContent = text; };
  const tick = t => {
    const p = Math.min(1, (t - from) / HOLD); btn.style.setProperty('--p', p); bar?.lift(p);
    if (p < 1) raf = requestAnimationFrame(tick);
    else { from = 0; btn.style.setProperty('--p', 0); bar?.good(); say('good', 'Good lift', bar ? LIFTERS[at].win : 'Three white lights. Come and do it for real.'); btn.querySelector('span').textContent = 'Lift again'; }
  };
  const down = () => { if (from) return; say('', 'Up, up, up', 'Keep holding.'); from = performance.now(); raf = requestAnimationFrame(tick); };
  const up = () => { if (!from) return; from = 0; cancelAnimationFrame(raf); btn.style.setProperty('--p', 0); bar?.lift(0); say('bad', 'No lift', 'Let go too early. Try again and hold it to the top.'); };
  const choose = step => {
    if (from) return; at = (at + step + LIFTERS.length) % LIFTERS.length; who.querySelector('b').textContent = LIFTERS[at].name; who.querySelector('span').textContent = LIFTERS[at].line;
    if (step) { bar.choose(at); btn.querySelector('span').textContent = 'Hold to lift'; say('', '160 kg. Your turn.', 'Press and hold. Do not let go early.'); }
  };
  if (bar) { who.hidden = false; choose(0); const [prev, next] = who.querySelectorAll('button'); prev.onclick = () => choose(-1); next.onclick = () => choose(1); }
  btn.addEventListener('pointerdown', e => { if (e.button) return; btn.setPointerCapture(e.pointerId); down(); });
  btn.addEventListener('pointerup', up); btn.addEventListener('pointercancel', up); btn.addEventListener('contextmenu', e => e.preventDefault());
  btn.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); down(); } });
  btn.addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter') up(); }); btn.addEventListener('blur', up);
}

// Timetable
{
  const names = Object.keys(WEEK), full = { Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday', Sat: 'Saturday', Sun: 'Sunday' };
  const show = d => {
    $('#days').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.d === d));
    $('#slots').innerHTML = WEEK[d].map(([t, n, k]) => `<li><time>${t}</time><b>${n}</b><i style="--c:${TINT[k]}"></i></li>`).join('');
  };
  $('#days').innerHTML = names.map(d => `<button type="button" data-d="${d}" aria-label="${full[d]}">${d}</button>`).join('');
  $('#days').onclick = e => { const b = e.target.closest('button'); if (b) show(b.dataset.d); };
  show(names[(new Date().getDay() + 6) % 7]);
}

// Free trial form: goes straight to the gym's dashboard
$('#form').addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.target, err = $('#err'), btn = f.querySelector('button'), d = Object.fromEntries(new FormData(f)); d.consent = f.consent.checked;
  const stop = (m, el) => { err.textContent = m; el?.focus(); };
  if (!d.name.trim()) return stop('Please add your name.', f.elements.name);
  if (d.phone.replace(/\D/g, '').length < 10) return stop('Please check your phone number.', f.elements.phone);
  if (!d.consent) return stop('Please tick the box so we can message you.', f.consent);
  err.textContent = ''; btn.disabled = true; btn.textContent = 'Sending';
  try {
    const r = await fetch('/api/enquiry', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) }), j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error);
    const done = document.createElement('div'); done.className = 'done'; done.tabIndex = -1; done.setAttribute('role', 'status');
    done.innerHTML = '<h3>You are in</h3><p></p><p><a href="dashboard/#enquiries">See your request in the owner dashboard</a></p>'; done.querySelector('p').textContent = `Thanks, ${d.name.trim().split(' ')[0]}. In the real site, the gym would now message you on WhatsApp. This is a demo, so nothing was sent.`;
    f.replaceWith(done); done.focus();
  } catch (x) { stop(x instanceof TypeError || !x.message ? 'That did not send. Please try again, or chat with us on WhatsApp.' : x.message); btn.disabled = false; btn.textContent = 'Book my free trial'; }
});
