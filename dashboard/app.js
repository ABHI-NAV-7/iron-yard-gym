import { queue, message, waLink, rupees, niceDate, daysBetween, renewedEnd, addDays, addMonths, readMembers, TEMPLATES } from './logic.js';

const $ = s => document.querySelector(s), dlg = $('#dlg'), side = $('#side');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const ICON = { today: '<path d="M4 5h16v15H4zM4 10h16M8 3v4M16 3v4"/>', enquiries: '<path d="M4 5h16v11H9l-5 4z"/>', members: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-4 3-6 6.5-6s5.900 2 6.500 6M16 5a3.500 3.500 0 0 1 0 6.500M18 14.500c2 .8 3.200 2.600 3.500 5.500"/>', payments: '<path d="M7 5h11M7 9h11M7 5h3.500a4 4 0 0 1 0 8H7l7 7"/>', settings: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>', site: '<path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/>', find: '<circle cx="11" cy="11" r="6.500"/><path d="m16 16 4.500 4.500"/>', add: '<path d="M12 5v14M5 12h14"/>', x: '<path d="m6 6 12 12M18 6 6 18"/>', chat: '<path d="M4 5h16v11H9l-5 4z"/>', clock: '<circle cx="12" cy="12" r="8"/><path d="M12 7.500V12l3 2"/>', tick: '<path d="m5 12.500 4.500 4.500L19 7"/>', call: '<path d="M5 4h4l1.500 5-2.500 1.500c1 2.300 2.700 4 5 5l1.500-2.500 5 1.500v4c-8 1.500-16-6.500-14.500-14.500z"/>' };
const ic = n => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[n]}</svg>`;
let S, me, raw, run = null, open = null, lastWay = 'upi', view = { mem: 'all', month: '' };

// ---- Server ----
async function api(method, url, body) {
  let r;
  try { r = await fetch(url, { method, headers: method === 'GET' ? {} : { 'Content-Type': 'application/json' }, body: method === 'GET' ? undefined : JSON.stringify(body || {}) }); }
  catch { throw new Error('Cannot reach the gym server. Check that it is running.'); }
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && url !== '/api/login') { dlg.close(); side.close(); await boot(); }
  if (!r.ok) throw new Error(j.error || 'Something went wrong');
  return j;
}
async function reload() { const s = await api('GET', '/api/state'), t = JSON.stringify(s); if (t === raw) return; raw = t; S = s; draw(); if (open && side.open) person(open.k, open.id); }
let timer;
const place = () => { const t = $('#toast'), host = dlg.open ? dlg : side.open ? side : document.body, on = t.matches(':popover-open'); if (on && t.parentNode === host) t.hidePopover(); else if (t.parentNode !== host) host.append(t); if (on) t.showPopover(); };
function toast(text, ...acts) { // acts: [label, function]
  const t = $('#toast'); t.innerHTML = `<span>${esc(text)}</span>` + acts.map(a => `<button type="button">${a[0]}</button>`).join('');
  t.querySelectorAll('button').forEach((x, i) => x.onclick = async () => { t.hidePopover(); try { await acts[i][1](); } catch (e) { toast(e.message); } });
  if (t.matches(':popover-open')) t.hidePopover(); place(); t.showPopover(); clearTimeout(timer); timer = setTimeout(() => t.hidePopover(), acts.length ? 9000 : 4000);
}

// ---- Facts about people ----
const member = id => S.members.find(m => m.id === id), enquiry = id => S.enquiries.find(e => e.id === id), left = m => daysBetween(S.today, m.end);
const isOpen = e => ['new', 'contacted', 'trial'].includes(e.stage), sum = a => a.reduce((t, p) => t + p.amount, 0), days = n => `${n} day${n === 1 ? '' : 's'}`, monthName = (x, o = { month: 'long', year: 'numeric' }) => new Date(x + '-01T00:00').toLocaleDateString('en-IN', o);
const price = m => Number(S.settings['price_' + m]) || Number(S.settings.price_1) * m, kindOf = m => left(m) < -30 ? 'winback' : left(m) < 0 ? 'overdue' : 'renewal';
const status = m => { const n = left(m); return m.gone ? 'Has left the gym' : n < 0 ? `Ended ${days(-n)} ago` : n === 0 ? 'Ends today' : n <= 7 ? `Ends in ${days(n)}` : `Paid until ${niceDate(m.end)}`; };
const stage = e => e.stage === 'new' ? `Asked ${e.created_on === S.today ? 'today' : niceDate(e.created_on)}` : e.stage === 'trial' ? `Trial ${e.trial_on === S.today ? 'today' : e.trial_on === addDays(S.today, 1) ? 'tomorrow' : niceDate(e.trial_on)}${e.trial_time ? ', ' + e.trial_time : ''}` : { contacted: 'Messaged, no trial yet', joined: 'Joined', lost: 'Not joining' }[e.stage];
const plate = (c, t) => `<span class="plate ${c}" aria-hidden="true">${t}</span>`;
const mPlate = m => { const n = left(m); return m.gone ? plate('x', ic('x')) : plate(n < 0 ? 'r' : n <= 7 ? 'y' : 'g', Math.min(999, Math.abs(n))); };
const ePlate = e => e.stage === 'trial' ? plate(e.trial_on < S.today ? 'r' : 'b', ic('today')) : plate({ joined: 'g', lost: 'x' }[e.stage] || 'b', ic({ new: 'chat', contacted: 'clock', joined: 'tick', lost: 'x' }[e.stage]));
const b = (a, id, t, cls = '', v = '') => `<button type="button" data-a="${a}" data-id="${id}" data-v="${v}" class="${cls}">${t}</button>`;
const waBtn = (m, t = 'WhatsApp') => m.no_wa ? `<a class="btn" href="tel:+${m.phone}">${ic('call')}Call</a>` : b('wa', m.id, t, 'wa', kindOf(m));
const row = (k, p, sub, mid, acts, one) => `<li>${k === 'm' ? mPlate(p) : ePlate(p)}<div class="who">${b('person', p.id, esc(p.name), '', k)}<small>${sub}</small></div>${mid ? `<div class="mid">${mid}</div>` : ''}<div class="acts ${one ? 'one' : ''}">${acts}</div></li>`;

// ---- Dialogs ----
const show = (html, wide) => { dlg.className = wide ? 'wide' : ''; dlg.firstElementChild.innerHTML = html; if (!dlg.open) dlg.showModal(); place(); dlg.querySelector('[autofocus],.go')?.focus(); };
const top = (title, sub = '', p = '') => `<div class="dtop">${p}<div><h2 id="dlg-title">${esc(title)}</h2>${sub ? `<p>${sub}</p>` : ''}</div><button type="button" class="bare x" data-close aria-label="Close">${ic('x')}</button></div>`;
const chips = (name, title, list, on) => `<fieldset><legend>${title}</legend>${list.map(([v, t, s]) => `<label class="chip"><input type="radio" name="${name}" value="${esc(v)}" ${String(v) === String(on) ? 'checked' : ''}><span>${t}${s ? `<small>${s}</small>` : ''}</span></label>`).join('')}</fieldset>`;
const field = (name, label, value = '', x = '', hint = '') => `<label>${label}<input name="${name}" value="${esc(value)}" ${x}>${hint ? `<small>${hint}</small>` : ''}</label>`;
function form(html, button, submit, { wide, live, alt = '' } = {}) {
  show(`<form>${html}<p class="err" role="alert"></p><div class="row">${alt}<button class="pri go">${button}</button></div></form>`, wide);
  const f = dlg.querySelector('form'), err = f.querySelector('.err'), go = f.querySelector('.go');
  f.onsubmit = async e => { e.preventDefault(); go.disabled = true; err.textContent = ''; try { const keep = await submit(Object.fromEntries(new FormData(f)), go); if (keep !== 'stay') { if (run) step(); else dlg.close(); } } catch (x) { err.textContent = x.message; } finally { go.disabled = false; } };
  if (live) { f.addEventListener('input', e => live(f.elements, e.target.name, go)); live(f.elements, '', go); }
  return f;
}
const WAYS = [['upi', 'UPI'], ['cash', 'Cash'], ['card', 'Card'], ['bank', 'Bank']], plans = (m, fee) => [...new Set([1, 3, 6, 12, m])].sort((x, y) => x - y).map(n => [n, `${n} month${n === 1 ? '' : 's'}`, rupees(n === m && fee ? fee : price(n))]);

function choosePayer() { // Take payment: search first, people who owe are already listed
  const due = S.members.filter(m => !m.gone && left(m) <= 7 && left(m) >= -90);
  show(`<div class="step">${top('Who is paying?')}<div class="find"><input id="payer" type="search" autofocus autocomplete="off" aria-label="Name or phone" placeholder="Type a name or phone">${ic('find')}</div><div id="payers"></div>${b('add', '', ic('add') + 'Add a new member')}</div>`);
  const list = () => { const q = $('#payer').value.trim(), l = q ? match(q).filter(x => x.k === 'm').map(x => x.p) : due; $('#payers').innerHTML = (q || !l.length ? '' : '<small>Fees due now</small>') + (l.slice(0, 6).map(m => pick('pay', 'm', m)).join('') || `<p class="empty">${q ? 'No member with that name or number.' : 'Nobody is due. Search for any member.'}</p>`); };
  $('#payer').oninput = list; $('#payer').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('#payers button')?.click(); } }; list();
}
const pick = (a, k, p, on = '') => `<button type="button" class="pick ${on}" data-a="${a}" data-id="${p.id}" data-v="${k}">${k === 'm' ? mPlate(p) : ePlate(p)}<span>${esc(p.name)}<small>${k === 'm' ? status(p) : 'Enquiry. ' + esc(stage(p))}</small></span></button>`;
const match = q => { const t = q.toLowerCase(), d = q.replace(/\D/g, ''), hit = p => p.name.toLowerCase().includes(t) || d.length > 2 && p.phone.includes(d); return [...S.members.filter(hit).map(p => ({ k: 'm', p })), ...S.enquiries.filter(e => e.stage !== 'joined' && hit(e)).map(p => ({ k: 'e', p }))].sort((x, y) => y.p.name.toLowerCase().startsWith(t) - x.p.name.toLowerCase().startsWith(t)); };

function pay(id) {
  const m = member(id), end = n => renewedEnd(m.end, Number(n), S.today); let own = false;
  form(top(m.name, esc(status(m)), mPlate(m)) + chips('months', 'Plan', plans(m.months, m.fee), m.months) + chips('method', 'Paid by', WAYS, lastWay) + `<div class="set">${field('amount', 'Amount (₹)', m.fee, 'type="number" inputmode="numeric" min="0" step="1" required')}${field('end', 'Plan runs to', end(m.months), 'type="date" required')}</div>`, '',
    async v => {
      await api('POST', `/api/members/${id}/renew`, v); lastWay = v.method; await reload(); const p = S.payments.find(x => x.member_id === id);
      toast(`${m.name} paid ${rupees(v.amount)}`, ...(m.no_wa || run ? [] : [['Send receipt', () => whatsapp('welcome', 'm', id)]]), ['Undo', () => undoPay(p.id)]);
    }, { live: (f, k, go) => { if (k === 'amount') own = true; if (k === 'months') { f.end.value = end(f.months.value); if (!own) f.amount.value = Number(f.months.value) === m.months ? m.fee : price(f.months.value); } go.textContent = `Save ${rupees(f.amount.value || 0)}`; } });
}
const undoPay = async id => { await api('DELETE', `/api/payments/${id}`); await reload(); toast('Payment removed'); };

function whatsapp(kind, k, id, counter = '') {
  const p = k === 'm' ? member(id) : enquiry(id), noPay = ['renewal', 'overdue'].includes(kind) && !S.settings.upi && !S.settings.pay_link, extra = run ? (k === 'm' ? b('pay', id, 'They paid') : b('trial', id, 'Book trial')) + b('skip', '', 'Skip') : '';
  show(`<div class="step">${counter}${top(p.name, esc(k === 'm' ? status(p) : stage(p)), k === 'm' ? mPlate(p) : ePlate(p))}<label>Message<textarea id="msg">${esc(message(kind, p, S.settings))}</textarea></label>${noPay ? '<p>Add your UPI ID in <a href="#settings" data-close>Settings</a> so people can pay from this message.</p>' : ''}<p class="err" role="alert"></p>
    <div class="row">${extra}${p.no_wa ? `<a class="btn pri go" href="tel:+${p.phone}">${ic('call')}Call</a>` : `<a class="btn wa go" id="send" target="_blank" rel="noopener">Open WhatsApp</a>`}</div><small>${p.no_wa ? 'They asked not to get WhatsApp messages.' : 'WhatsApp opens with this message ready. Press send there.'}</small></div>`);
  if (p.no_wa) { $('#msg').closest('label').remove(); return; }
  const link = () => $('#send').href = waLink(p.phone, $('#msg').value); link(); $('#msg').oninput = link; $('#send').focus();
  $('#send').onclick = async () => { try { await api('POST', '/api/messages', { kind, [k === 'm' ? 'member_id' : 'enquiry_id']: id }); await reload(); if (run) { run.done++; run.i++; step(); } else { dlg.close(); toast(`WhatsApp opened for ${p.name}`); } } catch (e) { dlg.querySelector('.err').textContent = e.message; } };
}

// Go through everyone on today's list, one tap each
const key = x => x.member ? 'm' + x.member.id : 'e' + x.enquiry.id;
function step() {
  const now = new Map(queue(S, S.today).map(x => [key(x), x])); while (run.i < run.list.length && !now.has(run.list[run.i])) run.i++;
  if (run.i >= run.list.length) { const n = run.done; run = null; dlg.close(); return toast(n ? `Done. You messaged ${n} ${n === 1 ? 'person' : 'people'}.` : 'You have reached the end of the list'); }
  const x = now.get(run.list[run.i]), p = x.member || x.enquiry, c = `<div class="prog" role="progressbar" aria-label="Person ${run.i + 1} of ${run.list.length}" aria-valuemin="0" aria-valuemax="${run.list.length}" aria-valuenow="${run.i}"><i style="width:${run.i / run.list.length * 100}%"></i></div><small>${run.i + 1} of ${run.list.length}</small>`;
  if (x.kind !== 'result') return whatsapp(x.kind, x.member ? 'm' : 'e', p.id, c);
  show(`<div class="step">${c}${top(p.name, esc(x.why), ePlate(p))}<div class="row">${b('skip', '', 'Skip')}${b('lost', p.id, 'Not joining')}${b('trial', p.id, 'New trial')}${b('join', p.id, 'They joined', 'pri go')}</div></div>`);
}

function memberForm(title, e, send, done) {
  let own = false, ownEnd = false;
  form(top(title) + `<div class="set">${field('name', 'Name', e.name, 'required maxlength="80" autocomplete="off" autofocus')}${field('phone', 'Phone', e.phone ? '+' + e.phone : '', 'type="tel" required autocomplete="off"')}</div>` + chips('months', 'Plan', plans(1), 1) + chips('method', 'Payment', [...WAYS, ['', 'Already paid']], lastWay) + `<div class="set">${field('fee', 'Amount (₹)', price(1), 'type="number" inputmode="numeric" min="0" step="1" required')}${field('end', 'Plan runs to', addMonths(S.today, 1), 'type="date" required')}</div>`, 'Save member',
    async v => { if (v.method) { v.amount = v.fee; lastWay = v.method; } const { id } = await send(v); await reload(); const m = member(id); done?.(); toast(`${m.name} is a member now`, ...(v.method && !run ? [['Send receipt', () => whatsapp('welcome', 'm', id)]] : [])); },
    { live: (f, k) => { if (k === 'fee') own = true; if (k === 'end') ownEnd = true; if (k === 'months') { if (!own) f.fee.value = price(f.months.value); if (!ownEnd) f.end.value = addMonths(S.today, Number(f.months.value)); } } });
}
function pasteMembers() {
  const P = () => ({ 1: price(1), 3: price(3), 6: price(6) }); let got = { good: [], bad: [] };
  form(top('Paste your member list', 'Copy the rows from Excel or Google Sheets and paste them here. You need a name, phone and plan end date. A fee is optional.') + '<label>Rows<textarea name="rows" autofocus required placeholder="Ravi Kumar&#9;98765 43210&#9;31/01/2027&#9;1500"></textarea></label><div id="read" aria-live="polite"></div>', 'Add members',
    async (v, go) => {
      if (!got.good.length) throw new Error('No rows are ready yet.'); let ok = 0; const no = [];
      for (const m of got.good) { try { await api('POST', '/api/members', m); ok++; go.textContent = `Adding ${ok} of ${got.good.length}`; } catch (e) { no.push(`${m.name}: ${e.message}`); } }
      await reload(); toast(`${ok} member${ok === 1 ? '' : 's'} added`); if (no.length) { $('#read').innerHTML = ''; dlg.querySelector('textarea').value = ''; got = { good: [], bad: [] }; go.textContent = 'Add members'; throw new Error(`${no.length} not added. ${no.slice(0, 4).join('. ')}`); }
    }, { wide: true, live: (f, k, go) => { got = readMembers(f.rows.value, P()); go.textContent = got.good.length ? `Add ${got.good.length} member${got.good.length === 1 ? '' : 's'}` : 'Add members'; go.disabled = !got.good.length;
      $('#read').innerHTML = (got.good.length ? `<h3>${got.good.length} ready</h3><ul class="log">${got.good.slice(0, 4).map(m => `<li><span>${esc(m.name)}<br><small>+${m.phone}</small></span><small>until ${niceDate(m.end)} ${m.end.slice(0, 4)}<br>${rupees(m.fee)}, ${m.months} month${m.months > 1 ? 's' : ''}</small></li>`).join('')}</ul>${got.good.length > 4 ? `<small>and ${got.good.length - 4} more</small>` : ''}` : '') + (got.bad.length ? `<p class="err">${got.bad.length} row${got.bad.length > 1 ? 's' : ''} will be left out: ${got.bad.slice(0, 3).map(x => `row ${x.line} (${x.why})`).join(', ')}</p>` : ''); } });
}
const confirmGone = (title, text, button, fn) => form(top(title, esc(text)), button, fn, { alt: '<button type="button" data-close autofocus>Keep</button>' });

// ---- One person: everything about them in one place ----
function person(k, id) {
  const p = k === 'm' ? member(id) : enquiry(id); if (!p) { open = null; return side.close(); } open = { k, id };
  const said = S.messages.filter(x => x[k === 'm' ? 'member_id' : 'enquiry_id'] === id).map(x => ({ on: x.sent_on, t: 'WhatsApp opened', s: { renewal: 'Renewal reminder', overdue: 'Fee reminder', winback: 'Come back message', enquiry: 'First reply', followup: 'Follow-up', trial: 'Trial reminder', welcome: 'Receipt' }[x.kind] })), paid = k === 'm' ? S.payments.filter(x => x.member_id === id).map(x => ({ on: x.paid_on, t: `Paid ${rupees(x.amount)}`, s: `${Object.fromEntries(WAYS)[x.method]}, plan to ${niceDate(x.new_end)}` })) : [];
  const log = [...said, ...paid, { on: p.joined_on || p.created_on, t: k === 'm' ? 'Added as a member' : `Asked through ${p.source}`, s: '' }].sort((x, y) => y.on.localeCompare(x.on)), closed = k === 'e' && !isOpen(p);
  const acts = k === 'm' ? b('pay', id, p.gone ? 'Rejoin' : 'Take payment', 'pri') + waBtn(p) : p.stage === 'joined' ? '' : closed ? b('reopen', id, 'Reopen', 'pri') : b('ewa', id, 'WhatsApp', 'wa') + b('trial', id, p.stage === 'trial' ? 'Move trial' : 'Book trial') + b('join', id, 'Joined');
  const more = k === 'm' ? b('edit', id, 'Edit details', 'bare') + b('flag', id, p.no_wa ? 'Allow WhatsApp' : 'Stop WhatsApp', 'bare', 'no_wa') + b('flag', id, p.gone ? 'Mark as active' : 'Left the gym', 'bare', 'gone') + b('del', id, 'Delete', 'bare danger', 'm') : (closed ? '' : b('lost', id, 'Not joining', 'bare')) + b('del', id, 'Delete', 'bare danger', 'e');
  const facts = k === 'm' ? [['Plan', `${p.months} month${p.months > 1 ? 's' : ''}, ${rupees(p.fee)}`], [p.end < S.today ? 'Ended' : 'Ends', `${niceDate(p.end)} ${p.end.slice(0, 4)}`]] : [['Wants', p.goal], ['Prefers', p.prefers], ['Trial', p.trial_on ? `${niceDate(p.trial_on)}${p.trial_time ? ', ' + p.trial_time : ''}` : '']];
  const typing = side.contains(document.activeElement) && document.activeElement.id === 'note'; if (typing) return;
  side.firstElementChild.innerHTML = `<div class="person"><div class="dtop">${k === 'm' ? mPlate(p) : ePlate(p)}<div><h2 id="side-title">${esc(p.name)}</h2><small class="${k === 'm' && !p.gone && left(p) < 0 ? 'late' : ''}">${esc(k === 'm' ? status(p) : stage(p))}</small></div><button type="button" class="bare x" data-close aria-label="Close">${ic('x')}</button></div>
    ${acts ? `<div class="acts">${acts}</div>` : ''}<dl><dt>Phone</dt><dd><a href="tel:+${p.phone}">+${p.phone}</a></dd>${facts.filter(x => x[1]).map(x => `<dt>${x[0]}</dt><dd>${esc(x[1])}</dd>`).join('')}</dl>
    <label>Note<textarea id="note" maxlength="500" placeholder="Injury, best time to call, anything useful">${esc(p.note)}</textarea></label><section><h3>History</h3><ul class="log">${log.map(x => `<li><span>${x.t}${x.s ? `<br><small>${esc(x.s)}</small>` : ''}</span><small>${niceDate(x.on)}</small></li>`).join('')}</ul></section><div class="more">${more}</div></div>`;
  $('#note').onchange = async e => { try { await api('PATCH', `/api/${k === 'm' ? 'members' : 'enquiries'}/${id}`, { note: e.target.value }); e.target.blur(); await reload(); toast('Note saved'); } catch (x) { toast(x.message); } };
  if (!side.open) { side.showModal(); place(); }
}

// ---- What each button does ----
const setStage = async (id, body) => { await api('PATCH', `/api/enquiries/${id}`, body); await reload(); };
const act = {
  person: (id, k) => { clearFind(); person(k, id); }, pay: id => pay(id), take: () => choosePayer(), start: () => { run = { list: queue(S, S.today).map(key), i: 0, done: 0 }; step(); }, skip: () => { run.i++; step(); },
  wa: (id, kind) => whatsapp(kind, 'm', id), ewa: id => { const e = enquiry(id); whatsapp({ new: 'enquiry', trial: 'trial' }[e.stage] || 'followup', 'e', id); },
  add: () => memberForm('Add member', {}, v => api('POST', '/api/members', v)), paste: () => pasteMembers(),
  join: id => memberForm(`${enquiry(id).name} is joining`, enquiry(id), v => api('POST', `/api/enquiries/${id}/join`, v), () => { if (open?.k === 'e' && open.id === id) side.close(); }),
  addenq: () => form(top('Add enquiry') + `<div class="set">${field('name', 'Name', '', 'required maxlength="80" autocomplete="off" autofocus')}${field('phone', 'Phone', '', 'type="tel" required autocomplete="off"')}</div>` + chips('source', 'How did they reach you?', ['Walk-in', 'Phone', 'Instagram', 'Referral'].map(x => [x, x]), 'Walk-in') + field('goal', 'What do they want?', '', 'maxlength="60"', 'Optional'), 'Save enquiry',
    async v => { const { id } = await api('POST', '/api/enquiries', v); await reload(); toast(`${v.name} added`, ['Book trial', () => act.trial(id)]); }),
  trial(id) {
    const e = enquiry(id), dd = [0, 1, 2, 3, 4, 5, 6].map(n => addDays(S.today, n)), day = d => new Date(d + 'T00:00').toLocaleDateString('en-IN', { weekday: 'short' }), on = dd.includes(e.trial_on) ? e.trial_on : dd[1], times = ['6 am', '7 am', '8 am', '9 am', '5 pm', '6 pm', '7 pm', '8 pm'];
    if (e.trial_time && !times.includes(e.trial_time)) times.push(e.trial_time);
    form(top(`Trial for ${e.name}`, e.prefers ? `Prefers ${esc(e.prefers.toLowerCase())}` : '', ePlate(e)) + chips('trial_on', 'Day', dd.map((d, i) => [d, i ? i === 1 ? 'Tomorrow' : day(d) : 'Today', niceDate(d)]), on) + chips('trial_time', 'Time', times.map(t => [t, esc(t)]), e.trial_time || (e.prefers === 'Evening' ? '6 pm' : '7 am')), 'Book trial',
      async v => { await setStage(id, { ...v, stage: 'trial' }); toast('Trial booked', ...(run ? [] : [['Tell them on WhatsApp', () => whatsapp('trial', 'e', id)]])); });
  },
  async lost(id) { const e = enquiry(id), was = e.stage; await setStage(id, { stage: 'lost' }); toast(`${e.name} marked as not joining`, ['Undo', () => setStage(id, { stage: was })]); if (run) step(); },
  reopen: async id => { await setStage(id, { stage: 'contacted' }); toast('Moved back to open enquiries'); },
  async flag(id, f) { const m = member(id), was = m[f], set = async v => { await api('PATCH', `/api/members/${id}`, { [f]: !!v }); await reload(); }; await set(!was); toast(f === 'gone' ? was ? `${m.name} is active again` : `${m.name} marked as left` : was ? 'WhatsApp allowed' : 'No more WhatsApp messages to them', ['Undo', () => set(was)]); },
  edit(id) { const m = member(id); form(top(`Edit ${m.name}`) + `<div class="set">${field('name', 'Name', m.name, 'required maxlength="80"')}${field('phone', 'Phone', '+' + m.phone, 'type="tel" required')}${field('months', 'Plan length in months', m.months, 'type="number" min="1" max="24" required')}${field('fee', 'Fee for this plan (₹)', m.fee, 'type="number" min="0" step="1" required')}${field('end', 'Plan runs to', m.end, 'type="date" required')}</div>`, 'Save changes', async v => { if (v.phone === '+' + m.phone) delete v.phone; await api('PATCH', `/api/members/${id}`, v); await reload(); toast('Saved'); }); },
  del(id, k) { const p = k === 'm' ? member(id) : enquiry(id); confirmGone(`Delete ${p.name}?`, k === 'm' ? 'Their details and messages are removed for good. Past payments stay in your totals. If they only stopped coming, use "Left the gym" instead.' : 'This enquiry and its history are removed for good.', `Delete ${p.name.split(' ')[0]}`, async () => { await api('DELETE', `/api/${k === 'm' ? 'members' : 'enquiries'}/${id}`); side.close(); await reload(); toast('Deleted'); }); },
  undo(id) { const p = S.payments.find(x => x.id === id); confirmGone('Remove this payment?', `${rupees(p.amount)} comes off your total${p.prev_end ? `, and the plan goes back to ending on ${niceDate(p.prev_end)}` : ''}.`, 'Remove payment', () => undoPay(id)); },
  filter(_, v) { view.mem = v; draw(); }, month(_, v) { view.month = v; draw(); }, async logout() { await api('POST', '/api/logout'); boot(); },
};

// ---- Screens ----
const head = (h, sub, right = '') => `<div class="head"><div><h1>${h}</h1>${sub ? `<p>${sub}</p>` : ''}</div>${right ? `<div>${right}</div>` : ''}</div>`;
const panel = (h, n, inner) => `<section class="panel"><header><h2>${h}</h2>${n ? `<small>${n}</small>` : ''}</header>${inner}</section>`;
const months = n => Array.from({ length: n }, (_, i) => addMonths(S.today.slice(0, 7) + '-01', i - n + 1).slice(0, 7)), took = m => sum(S.payments.filter(p => p.paid_on.startsWith(m)));
function bars(on) { const ms = months(6), v = ms.map(took), max = Math.max(...v, 1); return `<div class="bars" role="group" aria-label="Money collected in the last 6 months">${ms.map((m, i) => `<a href="#payments" data-m="${m}" class="${m === on ? 'on' : ''}" aria-label="${monthName(m)}: ${rupees(v[i])}"><span>${rupees(v[i])}</span><i style="height:${v[i] / max * 100}%"></i>${monthName(m, { month: 'short' })}</a>`).join('')}</div>`; }

const pages = {
  today() {
    const q = queue(S, S.today), date = new Date(S.today + 'T00:00').toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' }), live = S.members.filter(m => !m.gone), now = S.today.slice(0, 7), late = live.filter(m => left(m) < 0 && left(m) >= -30);
    if (!S.members.length && !S.enquiries.length) return head('Set up your gym', 'Three short steps, about five minutes.') + `<ol class="panel steps"><li>${plate('b', 1)}<div><h3>Add your gym details</h3><small>Name, WhatsApp number, prices and UPI ID</small></div><a class="btn ${S.settings.phone ? '' : 'pri'}" href="#settings">${S.settings.phone ? 'Done. Change' : 'Add details'}</a></li><li>${plate('y', 2)}<div><h3>Bring in your members</h3><small>Paste them from Excel, or add one by one</small></div><div class="acts">${b('paste', '', 'Paste list', S.settings.phone ? 'pri' : '')}${b('add', '', 'Add one')}</div></li><li>${plate('g', 3)}<div><h3>Look at your website</h3><small>Free trial requests from it land here</small></div><a class="btn" href="../" target="_blank">Open website</a></li></ol>`;
    const groups = [['New enquiries', ['enquiry']], ['Trials', ['result', 'trial']], ['Fees', ['overdue', 'renewal']], ['Follow up', ['followup', 'winback']]].map(([t, k]) => [t, q.filter(x => k.includes(x.kind))]).filter(g => g[1].length);
    const line = x => { const p = x.member || x.enquiry; return x.member ? row('m', p, `<span class="${left(p) < 0 ? 'late' : ''}">${status(p)}</span>, ${rupees(p.fee)}`, '', waBtn(p) + b('pay', p.id, x.kind === 'winback' ? 'Rejoin' : 'Paid')) : row('e', p, x.kind === 'result' ? `<span class="late">Trial was ${niceDate(p.trial_on)}. Did they come?</span>` : esc([stage(p), p.goal].filter(Boolean).join('. ')), '', x.kind === 'result' ? b('join', p.id, 'Joined', 'pri') + b('lost', p.id, 'No') : b('ewa', p.id, 'WhatsApp', 'wa') + (x.kind === 'trial' ? b('join', p.id, 'Joined') : b('trial', p.id, 'Book trial'))); };
    const soon = S.enquiries.filter(e => e.stage === 'trial' && e.trial_on >= S.today).sort((x, y) => x.trial_on.localeCompare(y.trial_on));
    return head(q.length ? `${q.length} ${q.length === 1 ? 'person' : 'people'} to contact` : 'All done for today', date, q.length ? b('start', '', 'Start, one by one', 'pri') : '') + `<div class="cols"><div>${groups.map(([t, l]) => panel(t, l.length, `<ul class="rows">${l.map(line).join('')}</ul>`)).join('') || panel('Nobody is waiting', '', '<p class="empty">New enquiries, trials and fees that need you will show up here.</p>')}</div>
      <aside>${panel('Money', '', `<div class="stats"><a href="#payments"><span>Collected in ${monthName(now, { month: 'long' })}</span><span class="num">${rupees(took(now))}</span></a><a href="#members" data-f="late"><span>Still to collect</span><span class="num ${late.length ? 'late' : ''}">${rupees(late.reduce((t, m) => t + m.fee, 0))}</span></a><a href="#members" data-f="all"><span>Active members</span><span class="num">${live.filter(m => left(m) >= 0).length}</span></a></div>${bars(now)}`)}${panel('Coming trials', soon.length || '', soon.length ? `<ul class="rows">${soon.slice(0, 5).map(e => row('e', e, esc(stage(e)), '', '', 1)).join('')}</ul>` : '<p class="empty">No trials booked.</p>')}</aside></div>`;
  },
  enquiries() {
    const col = (t, st, hint, next) => { const l = S.enquiries.filter(e => e.stage === st).sort((x, y) => st === 'trial' ? x.trial_on.localeCompare(y.trial_on) : 0); return `<section><header><h2>${t}</h2><small>${l.length}</small></header>${l.length ? `<ul>${l.map(e => `<li class="card"><div>${ePlate(e)}<div class="who">${b('person', e.id, esc(e.name), '', 'e')}<small>${esc(st === 'trial' ? stage(e) : [e.source, niceDate(e.created_on)].join(', '))}</small></div></div>${e.goal ? `<p>${esc(e.goal)}${e.prefers ? `, ${esc(e.prefers.toLowerCase())}` : ''}</p>` : ''}<div class="acts">${next(e)}</div></li>`).join('')}</ul>` : `<p class="none">${hint}</p>`}</section>`; };
    const old = S.enquiries.filter(e => !isOpen(e));
    return head('Enquiries', 'Everyone who asked about joining. Tap a name for details.', b('addenq', '', ic('add') + 'Add enquiry', 'pri')) + `<div class="board">${col('New', 'new', 'Trial requests from your website land here.', e => b('ewa', e.id, 'Reply', 'wa') + b('trial', e.id, 'Book trial'))}${col('Messaged', 'contacted', 'People you replied to who have no trial yet.', e => b('trial', e.id, 'Book trial', 'pri') + b('ewa', e.id, 'WhatsApp'))}${col('Trial booked', 'trial', 'Booked trials wait here until you mark the result.', e => b('join', e.id, 'Joined', 'pri') + (e.trial_on < S.today ? b('lost', e.id, 'No') : b('ewa', e.id, 'Remind')))}</div>${old.length ? `<details class="older"><summary>Finished (${old.length})</summary><div class="panel"><ul class="rows">${old.map(e => row('e', e, stage(e), '', e.stage === 'lost' ? b('reopen', e.id, 'Reopen') : '', 1)).join('')}</ul></div></details>` : ''}`;
  },
  members() {
    const sets = { all: ['Active', m => !m.gone && left(m) >= 0], soon: ['Ending this week', m => !m.gone && left(m) >= 0 && left(m) <= 7], late: ['Fees late', m => !m.gone && left(m) < 0], gone: ['Left', m => m.gone] }, l = S.members.filter(sets[view.mem][1]);
    return head('Members', 'The number on each plate is the days left, or days late in red.', b('paste', '', 'Paste from Excel') + b('add', '', ic('add') + 'Add member', 'pri')) + `<div class="seg">${Object.entries(sets).map(([k, [t, f]]) => `<button type="button" data-a="filter" data-v="${k}" aria-pressed="${view.mem === k}">${t} ${S.members.filter(f).length}</button>`).join('')}</div>` +
      `<div class="panel wide">${l.length ? `<ul class="rows">${l.map(m => { const due = left(m) <= 7 && !m.gone; return row('m', m, `<span class="${left(m) < 0 && !m.gone ? 'late' : ''}">${status(m)}</span>`, `<span>${m.months} month${m.months > 1 ? 's' : ''}, ${rupees(m.fee)}</span><small>+${m.phone}</small>`, (due ? waBtn(m) : '') + b('pay', m.id, due ? 'Paid' : m.gone ? 'Rejoin' : 'Renew'), !due); }).join('')}</ul>` : `<p class="empty">${{ all: 'No active members yet. Paste your list from Excel to add everyone at once.', soon: 'No plans end this week.', late: 'Nobody is late. Nice.', gone: 'Nobody has left.' }[view.mem]}</p>`}</div>`;
  },
  payments() {
    const all = [...new Set([...months(6), ...S.payments.map(p => p.paid_on.slice(0, 7))])].sort().reverse(), m = all.includes(view.month) ? view.month : S.today.slice(0, 7), l = S.payments.filter(p => p.paid_on.startsWith(m)).sort((x, y) => y.paid_on.localeCompare(x.paid_on) || y.id - x.id), how = Object.fromEntries(WAYS); let day = '';
    const newest = p => p.member_id && !S.payments.some(x => x.member_id === p.member_id && x.id > p.id);
    return head(rupees(sum(l)), `collected in ${monthName(m)}`, `<label><select id="month" aria-label="Month">${all.map(x => `<option value="${x}" ${x === m ? 'selected' : ''}>${monthName(x)}</option>`).join('')}</select></label>`) + `<div class="cols"><div>${panel('Payments', l.length || '', l.length ? `<ul class="rows">${l.map(p => { const h = p.paid_on !== day ? `<li class="day">${(day = p.paid_on) === S.today ? 'Today' : niceDate(day)}</li>` : '', w = member(p.member_id); return h + `<li><div class="who">${w ? b('person', w.id, esc(w.name), '', 'm') : '<b>Deleted member</b>'}<small>${how[p.method]}, plan to ${niceDate(p.new_end)}</small></div><div class="acts one"><b class="num amt">${rupees(p.amount)}</b>${newest(p) ? b('undo', p.id, 'Remove', 'bare') : ''}</div></li>`; }).join('')}</ul>` : '<p class="empty">No payments in this month.</p>')}</div>
      <aside>${panel('Last 6 months', '', bars(m))}${panel('How they paid', '', `<div class="stats">${WAYS.map(([k, t]) => [t, sum(l.filter(p => p.method === k))]).filter(x => x[1]).map(([t, n]) => `<div><span>${t}</span><span class="num">${rupees(n)}</span></div>`).join('') || '<p class="empty">Nothing yet.</p>'}</div>`)}</aside></div>`;
  },
  settings() {
    const s = S.settings, f = (k, t, x = '', h = '') => field(k, t, k === 'phone' && s[k] ? '+' + s[k] : s[k], x, h), names = { enquiry: 'First reply to an enquiry', followup: 'Follow-up when no trial is booked', trial: 'Trial reminder', welcome: 'Receipt after payment', renewal: 'Plan is ending soon', overdue: 'Plan has ended', winback: 'Left over a month ago' };
    return head('Settings', 'Changes save by themselves.', `<a class="btn" href="../" target="_blank">${ic('site')}See website</a>`) + `<form id="set" class="stack">${panel('Gym details', 'Shown on your website', `<div class="set">${f('name', 'Gym name', 'maxlength="60"')}${f('phone', 'WhatsApp number', 'type="tel"')}</div><div class="set">${f('address', 'Address', 'maxlength="600"')}${f('hours', 'Opening hours', 'maxlength="600"')}</div>`)}${panel('Prices', 'Shown on your website', `<div class="set">${[1, 3, 6].map(n => f('price_' + n, `${n} month${n > 1 ? 's' : ''} (₹)`, 'type="number" inputmode="numeric" min="1" step="1"')).join('')}</div>`)}${panel('Getting paid', 'Added to fee reminders', `<div class="set">${f('upi', 'UPI ID', 'maxlength="100" placeholder="yourgym@bank"')}${f('pay_link', 'Payment link', 'type="url" placeholder="https://"', 'Used instead of the UPI ID')}</div>`)}
      ${panel('WhatsApp messages', '', `<p class="empty">Words in { } are filled in for each person.</p>${Object.entries(names).map(([k, t]) => `<details><summary>${t}</summary><div><label>Message<textarea name="t_${k}" maxlength="600">${esc(s['t_' + k] || TEMPLATES[k])}</textarea></label><small>What they will see</small><p class="said" id="p_${k}">${esc(sample(k))}</p></div></details>`).join('')}`)}${me.demo ? '' : `<div>${b('logout', '', 'Sign out')}</div>`}</form>`;
  },
};
const sample = (k, text) => message(k, { name: 'Ravi Kumar', end: addDays(S.today, 3), fee: price(1), trial_on: addDays(S.today, 1), trial_time: '6 pm' }, text === undefined ? S.settings : { ...S.settings, ['t_' + k]: text });

const NAV = [['today', 'Today'], ['enquiries', 'Enquiries'], ['members', 'Members'], ['payments', 'Payments'], ['settings', 'Settings']], here = () => pages[location.hash.slice(1)] ? location.hash.slice(1) : 'today';
const same = d => d && document.querySelector(`[data-a="${d.a}"][data-id="${d.id || ''}"][data-v="${d.v || ''}"]`);
function draw() {
  const at = here(), n = { today: queue(S, S.today).length, enquiries: S.enquiries.filter(e => e.stage === 'new').length }, was = document.activeElement, keep = was?.dataset?.a && { ...was.dataset }, find = $('#find')?.value || '', on = was?.id === 'find';
  document.title = (n.today ? `(${n.today}) ` : '') + S.settings.name;
  $('#app').innerHTML = `<div class="shell"><nav class="nav" aria-label="Main"><strong>${esc(S.settings.name)}</strong>${NAV.map(([k, t]) => `<a href="#${k}" ${k === at ? 'aria-current="page"' : ''}>${ic(k)}${t}${n[k] ? `<span class="n">${n[k]}</span>` : ''}</a>`).join('')}<a class="foot" href="../" target="_blank">${ic('site')}Website</a></nav>
    <div><div class="top"><div class="find" role="search"><input id="find" type="search" autocomplete="off" placeholder="Find anyone" aria-label="Find anyone by name or phone" value="${esc(find)}">${ic('find')}<kbd>/</kbd><div id="hits"></div></div>${b('add', '', ic('add') + '<span class="t">Add member</span>').replace('<button', '<button aria-label="Add member"')}${b('take', '', ic('payments') + '<span class="t">Take payment</span>', 'pri').replace('<button', '<button aria-label="Take payment"')}</div>${me.demo ? '<div class="demo">Demo with sample people. Your changes stay in this browser and start fresh each day.</div>' : ''}<main>${pages[at]()}</main></div></div>`;
  if (on) { $('#find').focus(); hits(); } else if (keep) same(keep)?.focus({ preventScroll: true });
}

// ---- Search from anywhere: press / ----
let hot = 0;
const clearFind = () => { if ($('#find')) { $('#find').value = ''; $('#hits').innerHTML = ''; } };
function hits() { const q = $('#find').value.trim(), l = q ? match(q).slice(0, 7) : []; hot = Math.min(hot, Math.max(0, l.length - 1)); $('#hits').innerHTML = q ? `<div class="hits">${l.map((x, i) => pick('person', x.k, x.p, i === hot ? 'on' : '')).join('') || '<p class="empty" style="padding:12px">Nobody found. Check the spelling, or search by phone.</p>'}</div>` : ''; }
document.addEventListener('keydown', e => {
  if (e.key === '/' && !e.ctrlKey && !dlg.open && !side.open && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); $('#find')?.focus(); }
  if (e.target.id !== 'find') return;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); hot = Math.max(0, hot + (e.key === 'ArrowDown' ? 1 : -1)); hits(); } else if (e.key === 'Enter') $('#hits .on')?.click(); else if (e.key === 'Escape') clearFind();
});
document.addEventListener('input', e => { if (e.target.id === 'find') { hot = 0; hits(); } if (e.target.name?.startsWith('t_')) $('#p_' + e.target.name.slice(2)).textContent = sample(e.target.name.slice(2), e.target.value); });
document.addEventListener('click', async e => {
  if (!e.target.closest('.find')) { if ($('#hits')) $('#hits').innerHTML = ''; }
  if (e.target === dlg || e.target === side || e.target.closest('[data-close]')) { const d = e.target.closest('dialog'); if (d === dlg && dlg.querySelector('textarea[name=rows]')?.value && e.target === dlg) return; return d.close(); }
  const link = e.target.closest('a[data-m],a[data-f]'); if (link) { if (link.dataset.m) view.month = link.dataset.m; else view.mem = link.dataset.f; if (link.hash === location.hash) { e.preventDefault(); draw(); } return; }
  const t = e.target.closest('[data-a]'); if (!t) return;
  t.disabled = true; try { await act[t.dataset.a](Number(t.dataset.id), t.dataset.v); } catch (x) { toast(x.message); } finally { t.disabled = false; }
});
document.addEventListener('change', async e => {
  if (e.target.id === 'month') { view.month = e.target.value; draw(); }
  if (!e.target.closest('#set')) return; const i = e.target, box = i.closest('label'); box.querySelector('.err')?.remove(); i.removeAttribute('aria-invalid');
  try { if (!i.checkValidity()) throw new Error(i.validationMessage); await api('PUT', '/api/settings', { [i.name]: i.value }); S.settings = (await api('GET', '/api/state')).settings; toast('Saved'); }
  catch (x) { i.setAttribute('aria-invalid', 'true'); box.insertAdjacentHTML('beforeend', `<small class="err" role="alert">${esc(x.message)}</small>`); }
});
document.addEventListener('submit', e => { if (e.target.id === 'set') e.preventDefault(); });
dlg.addEventListener('close', () => { if (dlg.open) return; run = null; dlg.firstElementChild.innerHTML = ''; place(); }); side.addEventListener('close', () => { place(); const o = open; open = null; if (o) same({ a: 'person', id: o.id, v: o.k })?.focus({ preventScroll: true }); });
addEventListener('hashchange', () => { if (S) { dlg.close(); side.close(); document.activeElement?.blur(); draw(); scrollTo(0, 0); } });
// Look for new website enquiries, but never while someone is working in a form
setInterval(async () => { if (!S || document.hidden || dlg.open || side.open || here() === 'settings' || document.activeElement?.id === 'find') return; const had = new Set(S.enquiries.map(e => e.id)); try { await reload(); const e = S.enquiries.find(x => !had.has(x.id)); if (e) toast(`New enquiry from ${e.name}`, ['Reply', () => act.ewa(e.id)]); } catch { /* the next check tries again */ } }, 15000);

async function boot() {
  S = raw = null; me = await api('GET', '/api/me'); if (me.in) return reload(); const first = me.setup;
  $('#app').innerHTML = `<div class="gate"><form id="gate"><h1>${first ? 'Set up your dashboard' : 'Sign in'}</h1>${first && !me.local ? '<p>Open this page on the computer that runs the gym server to set the first password.</p>' : `<p>${first ? 'Choose a password with at least 10 characters. It protects your members\' details.' : 'Enter your gym password.'}</p><label>Password<input id="pw" type="password" required ${first ? 'minlength="10" autocomplete="new-password"' : 'autocomplete="current-password"'}></label><p class="err" role="alert"></p><button class="pri">${first ? 'Save password' : 'Sign in'}</button>`}</form></div>`;
  const f = $('#gate'); f.onsubmit = async e => { e.preventDefault(); try { await api('POST', first ? '/api/setup' : '/api/login', { password: $('#pw').value }); await boot(); } catch (x) { f.querySelector('.err').textContent = x.message; } }; $('#pw')?.focus();
}
boot().catch(e => { $('#app').innerHTML = `<div class="gate"><form><h1>Not connected</h1><p>${esc(e.message)}</p></form></div>`; });
