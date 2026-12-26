// Stands in for server.js on GitHub Pages, which cannot run a server. Sample people only, kept in this browser, fresh each day.
// shortcut: repeats the rules in server.js, drop this file once the real server is online. demo.test.js checks the two agree.
import { today, isDate, phone, addDays, addMonths, TEMPLATES } from './dashboard/logic.js';

const KEY = 'gym-demo', METHODS = ['cash', 'upi', 'card', 'bank'];
class Bad extends Error { constructor(m, status = 400) { super(m); this.status = status; } }
const text = (v, max, label) => { const s = String(v ?? '').trim(); if (label && !s) throw new Bad(`${label} is needed`); if (s.length > max) throw new Bad(`${label || 'Text'} is too long`); return s; };
const whole = (v, min, max, label) => { const n = Number(v); if (v === '' || v == null || !Number.isInteger(n) || n < min || n > max) throw new Bad(`${label} must be a whole number from ${min} to ${max}`); return n; };
const date = (v, label) => { if (!isDate(v)) throw new Bad(`${label} is not a valid date`); return v; };
const oneOf = (v, list, label) => { if (!list.includes(v)) throw new Bad(`${label} is not valid`); return v; };
const number = v => { const p = phone(v); if (!p) throw new Bad('Enter a valid phone number, such as 98765 43210'); return p; };
const add = (list, row) => { row = { id: Math.max(0, ...list.map(x => x.id)) + 1, ...row }; list.push(row); return row; };
const need = (list, id) => { const x = list.find(r => r.id === id); if (!x) throw new Bad('That record no longer exists', 404); return x; };

export function seed() {
  const t = today(), D = { day: t, settings: { name: 'Iron Yard Gym', phone: '910000000099', address: 'Main Road, above the pharmacy', hours: 'Monday to Saturday, 6 am to 10 pm. Sunday, 7 am to noon.', upi: 'ironyard@sample', pay_link: '', price_1: '1500', price_3: '4100', price_6: '7200' }, members: [], enquiries: [], payments: [], messages: [] };
  let n = 0; const tel = () => '910000' + String(++n).padStart(6, '0');
  const M = (name, months, fee, end, ago = 400, x = {}) => add(D.members, { name, phone: tel(), months, fee, joined_on: addDays(t, -ago), end, note: '', no_wa: 0, gone: 0, ...x }).id;
  const E = (name, goal, prefers, source, stage, ago, trial, trial_time = '') => add(D.enquiries, { name, phone: tel(), goal, prefers, source, stage, trial_on: trial === undefined ? null : addDays(t, trial), trial_time, note: '', created_on: addDays(t, -ago), member_id: null });
  const d = x => addDays(t, x);
  M('Ravi Kumar', 3, 4100, d(3)); M('Meena Reddy', 1, 1500, d(0)); M('Imran Shaikh', 1, 1500, d(-3)); M('Joseph Mathew', 1, 1500, d(-12), 200, { note: 'Travels for work' });
  M('Divya Rao', 6, 7200, d(6)); M('Lakshmi Iyer', 1, 1500, d(2), 90, { no_wa: 1 }); M('Tarun Bose', 3, 4100, d(-48));
  ['Karan Gupta', 'Farah Khan', 'Suresh Naik', 'Pooja Sharma', 'Anil Verma', 'Nisha Thomas', 'Vivek Joshi', 'Sneha Pillai', 'Harish Babu', 'Zoya Ali', 'Manoj Das', 'Ritu Sen'].forEach((name, i) => {
    const months = [1, 3, 6][i % 3], fee = [1500, 4100, 7200][i % 3], on = d(-[0, 2, 5, 9, 14, 19, 24, 33, 38, 28, 47, 54][i]), end = addMonths(on, months);
    add(D.payments, { member_id: M(name, months, fee, end), amount: fee, method: METHODS[i % 3], paid_on: on, prev_end: on, new_end: end });
  });
  E('Arjun Patel', 'Get stronger', 'Evening', 'Website', 'new', 0); E('Sana Mirza', 'Lose fat', 'Morning', 'Instagram', 'trial', 2, 0, '6 pm');
  E('Vikram Singh', 'Start from zero', 'Evening', 'Walk-in', 'contacted', 3); E('Leela Menon', 'Join a class', 'Morning', 'Website', 'trial', 5, -1, '7 am'); E('Rahul Jain', 'Get stronger', 'Evening', 'Phone', 'lost', 20);
  return D;
}

let memory; // used when the browser blocks storage
const load = () => { let D; try { D = JSON.parse(localStorage.getItem(KEY)); } catch { /* use memory */ } D ??= memory && structuredClone(memory); return D?.day === today() ? D : seed(); };
const store = D => { memory = D; try { localStorage.setItem(KEY, JSON.stringify(D)); } catch { /* memory only */ } };

const pay = (D, m, b, prev) => add(D.payments, { member_id: m.id, amount: whole(b.amount, 0, 1e6, 'Amount'), method: oneOf(b.method, METHODS, 'Payment method'), paid_on: today(), prev_end: prev, new_end: m.end });
function addMember(D, b) {
  const m = { name: text(b.name, 80, 'Name'), phone: number(b.phone), months: whole(b.months, 1, 24, 'Plan length'), fee: whole(b.fee, 0, 1e6, 'Fee'), joined_on: today(), end: date(b.end, 'End date'), note: text(b.note, 500), no_wa: 0, gone: 0 };
  if (D.members.some(x => !x.gone && x.phone === m.phone && x.name.toLowerCase() === m.name.toLowerCase())) throw new Bad('This member is already on the list');
  const row = add(D.members, m); if (b.amount !== undefined && b.amount !== '') pay(D, row, b, null); return row.id;
}
const addEnquiry = (D, b, source) => add(D.enquiries, { name: text(b.name, 80, 'Name'), phone: number(b.phone), goal: text(b.goal, 60), prefers: text(b.prefers, 40), source, stage: 'new', trial_on: null, trial_time: '', note: text(b.note, 500), created_on: today(), member_id: null }).id;
const ok = { ok: true }, newest = l => [...l].sort((a, b) => b.id - a.id);

const routes = {
  'GET /api/site': D => ({ name: D.settings.name, phone: '', address: D.settings.address, hours: D.settings.hours, prices: [1, 3, 6].map(m => ({ months: m, fee: Number(D.settings['price_' + m]) })) }), // no phone, so the demo site offers no chat link
  'GET /api/me': () => ({ in: true, setup: false, local: true, demo: true }),
  'GET /api/state': D => ({ today: today(), settings: D.settings, members: [...D.members].sort((a, b) => a.end.localeCompare(b.end) || a.id - b.id), enquiries: newest(D.enquiries), payments: newest(D.payments), messages: newest(D.messages) }),
  'POST /api/enquiry': (D, b) => { if (b.website) return ok; if (b.consent !== true) throw new Bad('Please tick the box so we can message you'); const p = number(b.phone); text(b.name, 80, 'Name'); if (!D.enquiries.some(e => e.phone === p && ['new', 'contacted'].includes(e.stage) && e.created_on >= addDays(today(), -7))) addEnquiry(D, b, 'Website'); return ok; },
  'POST /api/members': (D, b) => ({ id: addMember(D, b) }),
  'PATCH /api/members/:id': (D, b, id) => {
    const m = need(D.members, id); Object.assign(m, { name: text(b.name ?? m.name, 80, 'Name'), phone: b.phone === undefined || b.phone === m.phone ? m.phone : number(b.phone), months: whole(b.months ?? m.months, 1, 24, 'Plan length'), fee: whole(b.fee ?? m.fee, 0, 1e6, 'Fee'), end: date(b.end ?? m.end, 'End date'), note: text(b.note ?? m.note, 500), no_wa: +!!(b.no_wa ?? m.no_wa), gone: +!!(b.gone ?? m.gone) }); return ok;
  },
  'DELETE /api/members/:id': (D, b, id) => { need(D.members, id); D.members = D.members.filter(m => m.id !== id); D.messages = D.messages.filter(m => m.member_id !== id); for (const x of [...D.payments, ...D.enquiries]) if (x.member_id === id) x.member_id = null; return ok; },
  'POST /api/members/:id/renew': (D, b, id) => { const m = need(D.members, id), months = whole(b.months, 1, 24, 'Plan length'), end = date(b.end, 'New end date'), prev = m.end; if (end <= m.end || end < today()) throw new Bad('The new end date must be later than the current one, and not in the past'); Object.assign(m, { months, fee: whole(b.amount, 0, 1e6, 'Amount'), end, gone: 0 }); pay(D, m, b, prev); return ok; },
  'DELETE /api/payments/:id': (D, b, id) => {
    const p = need(D.payments, id);
    if (p.prev_end) {
      if (!p.member_id) throw new Bad('This member was deleted, so the payment stays');
      if (D.payments.some(x => x.member_id === p.member_id && x.id > id)) throw new Bad("Undo this member's newest payment first");
      const m = need(D.members, p.member_id); if (m.end !== p.new_end) throw new Bad('The end date was changed after this payment. Edit the member instead.'); m.end = p.prev_end;
    }
    D.payments = D.payments.filter(x => x.id !== id); return ok;
  },
  'POST /api/enquiries': (D, b) => ({ id: addEnquiry(D, b, oneOf(b.source, ['Walk-in', 'Phone', 'Instagram', 'Referral'], 'Source')) }),
  'PATCH /api/enquiries/:id': (D, b, id) => {
    const e = need(D.enquiries, id), stage = oneOf(b.stage ?? e.stage, ['new', 'contacted', 'trial', 'joined', 'lost'], 'Stage'); if (stage === 'joined' && e.stage !== 'joined') throw new Bad('Use Joined to add them as a member');
    const on = b.trial_on ?? e.trial_on; if (stage === 'trial') date(on, 'Trial date'); Object.assign(e, { stage, trial_on: on || null, trial_time: text(b.trial_time ?? e.trial_time, 20), note: text(b.note ?? e.note, 500) }); return ok;
  },
  'DELETE /api/enquiries/:id': (D, b, id) => { need(D.enquiries, id); D.enquiries = D.enquiries.filter(e => e.id !== id); D.messages = D.messages.filter(m => m.enquiry_id !== id); return ok; },
  'POST /api/enquiries/:id/join': (D, b, id) => { const e = need(D.enquiries, id); if (e.stage === 'joined') throw new Bad('They have already joined'); e.member_id = addMember(D, b); e.stage = 'joined'; return { id: e.member_id }; },
  'POST /api/messages': (D, b) => {
    oneOf(b.kind, Object.keys(TEMPLATES), 'Message');
    if (b.enquiry_id) { const e = need(D.enquiries, b.enquiry_id); if (e.stage === 'new') e.stage = 'contacted'; } else if (need(D.members, b.member_id).no_wa) throw new Bad('This member asked not to get WhatsApp messages');
    add(D.messages, { member_id: b.enquiry_id ? null : b.member_id, enquiry_id: b.enquiry_id ?? null, kind: b.kind, sent_on: today() }); return ok;
  },
  'PUT /api/settings': (D, b) => {
    for (const [k, v] of Object.entries(b)) {
      let s; if (/^price_[136]$/.test(k)) s = String(whole(v, 1, 1e6, 'Price')); else if (k === 'phone') s = String(v).trim() ? number(v) : ''; else if (k === 'pay_link') { s = text(v, 300); if (s && !/^https:\/\/\S+$/.test(s)) throw new Bad('The payment link must start with https://'); }
      else if (k === 'name') s = text(v, 60, 'Gym name'); else if (['address', 'hours', 'upi'].includes(k) || k.startsWith('t_') && Object.hasOwn(TEMPLATES, k.slice(2))) s = text(v, 600); else throw new Bad('Unknown setting');
      D.settings[k] = s;
    } return ok;
  },
};

export function handle(method, url, body = {}) { // changes are kept only when the whole step worked
  const m = /^(\/api\/\w+)\/(\d+)(\/\w+)?$/.exec(url), fn = routes[`${method} ${m ? m[1] + '/:id' + (m[3] || '') : url}`];
  try { if (!fn) throw new Bad('Not found', 404); const D = load(), out = structuredClone(fn(D, body, m ? Number(m[2]) : undefined)); if (method !== 'GET') store(D); return { status: 200, body: out }; }
  catch (e) { if (!(e instanceof Bad)) throw e; return { status: e.status, body: { error: e.message } }; }
}
const real = globalThis.fetch;
globalThis.fetch = async (url, o = {}) => { if (typeof url !== 'string' || !url.startsWith('/api/')) return real(url, o); const r = handle(o.method || 'GET', url, o.body ? JSON.parse(o.body) : {}); return new Response(JSON.stringify(r.body), { status: r.status, headers: { 'Content-Type': 'application/json' } }); };
