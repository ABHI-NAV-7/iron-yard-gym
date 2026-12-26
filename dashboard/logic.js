// Rules shared by the server and the dashboard page. Dates are 'YYYY-MM-DD' strings, money is whole rupees.

export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
const utc = d => { const [y, m, n] = d.split('-').map(Number); return Date.UTC(y, m - 1, n); };
const iso = ms => new Date(ms).toISOString().slice(0, 10);
export const isDate = d => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) && !isNaN(utc(d)) && iso(utc(d)) === d;
export const daysBetween = (from, to) => Math.round((utc(to) - utc(from)) / 864e5);
export const addDays = (d, n) => iso(utc(d) + n * 864e5);
export function addMonths(d, n) {
  const [y, m, day] = d.split('-').map(Number);
  const last = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate(); // 31 Jan + 1 month stays in February
  return iso(Date.UTC(y, m - 1 + n, Math.min(day, last)));
}
export const renewedEnd = (end, months, now) => addMonths(end > now ? end : now, months);

// Returns digits with country code, as wa.me needs, or null. Bare numbers are treated as Indian.
export function phone(raw) {
  const s = String(raw ?? '').trim(), n = s.replace(/\D/g, '');
  if (/^[6-9]\d{9}$/.test(n)) return '91' + n;
  if (/^0[6-9]\d{9}$/.test(n)) return '91' + n.slice(1);
  if (/^91[6-9]\d{9}$/.test(n)) return n;
  if (/^910000\d{6}$/.test(n)) return n; // the demo's sample numbers, which belong to nobody
  if (s.startsWith('+') && !n.startsWith('91') && /^[1-9]\d{7,14}$/.test(n)) return n;
  return null;
}

export const rupees = n => '₹' + Number(n).toLocaleString('en-IN');
export const niceDate = d => new Date(utc(d)).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });

export const TEMPLATES = {
  renewal: 'Hi {name}, your plan at {gym} ends on {end}. Renew for {amount} to keep training. {pay}',
  overdue: 'Hi {name}, your plan at {gym} ended on {end}. Renew for {amount} and carry on where you left off. {pay}',
  winback: 'Hi {name}, we have missed you at {gym}. Want to come back? Reply here and I will sort it out for you.',
  enquiry: 'Hi {name}, thanks for asking about {gym}. When would you like to come in for your free trial?',
  followup: 'Hi {name}, still thinking about {gym}? Your free trial is open. Which day suits you?',
  trial: 'Hi {name}, see you at {gym} for your free trial on {trial}. Bring shoes and a towel.',
  welcome: 'Hi {name}, payment of {amount} received. Your plan at {gym} runs to {end}. Thank you!',
};

export function message(kind, person, settings) {
  const pay = settings.pay_link ? `Pay here: ${settings.pay_link}` : settings.upi ? `UPI: ${settings.upi}` : '';
  const v = {
    name: person.name.split(' ')[0], gym: settings.name, pay,
    end: person.end ? niceDate(person.end) : '', amount: person.fee != null ? rupees(person.fee) : '',
    trial: person.trial_on ? niceDate(person.trial_on) + (person.trial_time ? ' at ' + person.trial_time : '') : '',
  };
  return (settings['t_' + kind] || TEMPLATES[kind]).replace(/\{(\w+)\}/g, (m, k) => v[k] ?? m).trim();
}
export const waLink = (number, text) => `https://wa.me/${number}?text=${encodeURIComponent(text)}`;

// Everyone the gym should contact today, most urgent first.
export function queue({ members, enquiries, messages }, now) {
  const last = {};
  for (const m of messages) {
    const k = m.enquiry_id ? 'e' + m.enquiry_id : 'm' + m.member_id;
    if (!last[k] || m.sent_on > last[k]) last[k] = m.sent_on;
  }
  const quiet = (k, days) => !last[k] || daysBetween(last[k], now) >= days;
  const out = [];
  for (const e of enquiries) {
    const k = 'e' + e.id;
    if (e.stage === 'new') out.push({ rank: 0, kind: 'enquiry', enquiry: e, why: 'New enquiry, not answered yet' });
    else if (e.stage === 'trial' && e.trial_on < now) out.push({ rank: 1, kind: 'result', enquiry: e, why: `Trial was ${niceDate(e.trial_on)}. Did they come?` });
    else if (e.stage === 'trial' && e.trial_on === now && quiet(k, 1)) out.push({ rank: 1, kind: 'trial', enquiry: e, why: `Trial today${e.trial_time ? ' at ' + e.trial_time : ''}` });
    else if (e.stage === 'contacted' && quiet(k, 2) && daysBetween(e.created_on, now) <= 14) out.push({ rank: 4, kind: 'followup', enquiry: e, why: 'No trial booked yet' });
  }
  for (const m of members) {
    if (m.gone) continue;
    const left = daysBetween(now, m.end), k = 'm' + m.id;
    if (left < 0 && left >= -30 && quiet(k, 3)) out.push({ rank: 2, kind: 'overdue', member: m, why: `Ended ${-left} day${left === -1 ? '' : 's'} ago` });
    else if (left >= 0 && left <= 7 && quiet(k, 3)) out.push({ rank: 3, kind: 'renewal', member: m, why: left === 0 ? 'Ends today' : `Ends in ${left} day${left === 1 ? '' : 's'}` });
    else if (left < -30 && left >= -90 && quiet(k, 30)) out.push({ rank: 5, kind: 'winback', member: m, why: `Left ${-left} days ago` });
  }
  return out.sort((a, b) => a.rank - b.rank);
}

// Reads members pasted from Excel or Google Sheets. Columns can be in any order; rows without a phone number are reported.
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
export function readDate(s) {
  s = s.trim(); if (isDate(s)) return s;
  const a = /^(\d{1,2})[\/.\- ]([a-z]{3,9}|\d{1,2})[\/.\-, ]+(\d{4}|\d{2})$/i.exec(s); if (!a) return null; // day first, as in India
  const m = /\d/.test(a[2]) ? +a[2] : MONTHS.indexOf(a[2].slice(0, 3).toLowerCase()) + 1, d = `${a[3].length === 2 ? '20' + a[3] : a[3]}-${String(m).padStart(2, '0')}-${a[1].padStart(2, '0')}`;
  return isDate(d) ? d : null;
}
export function readMembers(text, prices) {
  const good = [], bad = [];
  text.split(/\r?\n/).forEach((line, i) => {
    if (!line.trim()) return;
    const cells = (line.includes('\t') ? line.split('\t') : line.match(/("[^"]*"|[^,]*)(,|$)/g).map(c => c.replace(/,$/, ''))).map(c => c.replace(/^"|"$/g, '').trim()).filter(Boolean);
    const m = { name: '', phone: null, end: null, fee: null };
    for (const c of cells) {
      const d = readDate(c), money = /^(₹|rs\.?)?\s*[\d,]+(\.0+)?$/i.test(c) ? Number(c.replace(/\.0+$/, '').replace(/[^\d]/g, '')) : NaN;
      if (!m.end && d) m.end = d; else if (!m.phone && phone(c)) m.phone = phone(c); else if (m.fee === null && money >= 100 && money <= 1e5) m.fee = money; else if (!m.name && /\p{L}/u.test(c)) m.name = c.slice(0, 80);
    }
    if (!/\d/.test(line)) { if (i) bad.push({ line: i + 1, text: line, why: 'no phone number' }); return; } // the first line may be headings
    const why = !m.name ? 'no name' : !m.phone ? 'phone number not clear' : !m.end ? 'no end date' : '';
    if (why) return bad.push({ line: i + 1, text: line, why });
    m.months = m.fee === prices[6] ? 6 : m.fee === prices[3] ? 3 : 1; m.fee ??= prices[1]; good.push(m);
  });
  return { good, bad };
}
