const SESSION_KEY = 'kb_portal_key';
const API = '/.netlify/functions/bookings';
let currentLiveBookings = {};
let portalFilter = 'pending';
let portalPollInterval = null;
let editingId = null;

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
const getKey = () => sessionStorage.getItem(SESSION_KEY) || '';

function toast(msg) {
  const el = document.getElementById('toast-msg');
  el.textContent = msg; el.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => el.classList.remove('show'), 3200);
}

async function api(url, method = 'GET', body) {
  const res = await fetch(url, {
    method,
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json', 'X-Portal-Key': getKey() },
    body: body ? JSON.stringify(body) : undefined
  });
  let data = {};
  try { data = await res.json(); } catch (_) {}
  if (res.status === 401) { logout(); throw new Error('Sitzung abgelaufen – bitte neu anmelden.'); }
  return { ok: res.ok, status: res.status, data };
}

async function refreshPortalData() {
  try {
    const { ok, data } = await api(API);
    if (ok) currentLiveBookings = data || {};
    else toast('Server-Fehler beim Laden der Buchungen');
  } catch (e) { if (e.message) toast(e.message); return; }
  updateFilterButtons();
  renderPortalList();
  renderFinancialSummary();
  pcDetectNew();
  renderPortalCalendar();
}

function allBookings() { return Object.values(currentLiveBookings || {}).flat(); }

function setPortalFilter(filter) {
  portalFilter = filter;
  updateFilterButtons();
  renderPortalList();
}

function updateFilterButtons() {
  const list = allBookings();
  const labels = { all: 'Alle', pending: 'Anfragen', confirmed: 'Bestätigt', declined: 'Abgelehnt' };
  Object.keys(labels).forEach(f => {
    const btn = document.getElementById('filter-' + f);
    if (!btn) return;
    const n = f === 'all' ? list.length : list.filter(b => b.status === f).length;
    btn.textContent = `${labels[f]} (${n})`;
    btn.classList.toggle('btn-gold', portalFilter === f);
  });
}

async function loginEmployee() {
  const input = document.getElementById('employee-password');
  const err = document.getElementById('login-error');
  err.style.display = 'none';
  try {
    const res = await fetch(API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'login', username: (document.getElementById('employee-username')||{}).value || '', password: input.value })
    });
    let data = {};
    try { data = await res.json(); } catch (_) {}
    if (!res.ok || data.success !== true) {
      err.textContent = res.status === 401 ? 'Account-Name oder Passwort ist falsch.' : (data.message || 'Anmeldung gerade nicht möglich. Bitte erneut versuchen.');
      throw new Error('login-failed');
    }
    sessionStorage.setItem(SESSION_KEY, data.token || input.value);
    input.value = '';
    await enterPortal();
  } catch (e) {
    if (e.message !== 'login-failed') {
      err.textContent = 'Server nicht erreichbar. Bitte Internetverbindung prüfen und erneut versuchen.';
    }
    err.style.display = 'block';
    input.value = '';
  }
}

async function enterPortal() {
  document.getElementById('login-section').style.display = 'none';
  document.getElementById('portal-content').style.display = 'block';
  document.getElementById('kb-tabbar').style.display = 'flex';
  document.body.classList.add('kb-in');
  await refreshPortalData();
  await refreshCouponList();
  if (!portalPollInterval) {
    portalPollInterval = setInterval(() => { if (!document.hidden) refreshPortalData(); }, 10000);
  }
}

function logout() {
  sessionStorage.removeItem(SESSION_KEY);
  location.reload();
}

if (getKey()) enterPortal();

async function generateEmployeeCode() {
  const val = document.getElementById('custom-discount-val')?.value || 10;
  const btn = document.getElementById('gen-code-btn');
  const container = document.getElementById('last-code-container');
  const display = document.getElementById('last-gen-code');
  btn.disabled = true;
  btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> ...';
  try {
    const { ok, data } = await api('/.netlify/functions/coupon', 'POST', { action: 'generate', discount: val });
    if (ok && data.success) {
      container.style.display = 'block';
      display.innerHTML = `<strong style="font-size:1.2rem; color:var(--gold);">${esc(data.code)}</strong> <span style="margin-left:8px; opacity:0.6;">(-${esc(data.discount)}€)</span>`;
      try { await navigator.clipboard.writeText(data.code); toast('Code kopiert: ' + data.code); } catch (_) { toast('Gutschein erstellt: ' + data.code); }
      await refreshCouponList();
    } else {
      toast('Server-Fehler: ' + (data.message || 'Unbekannter Fehler'));
    }
  } catch (e) { if (e.message) toast(e.message); }
  finally { btn.disabled = false; btn.innerHTML = 'Code erstellen'; }
}

async function refreshCouponList() {
  const container = document.getElementById('employee-coupon-list');
  if (!container) return;
  container.innerHTML = '<div class="coupon-empty"><i class="fas fa-spinner fa-spin"></i> Gutscheine werden geladen …</div>';
  try {
    const { ok, data } = await api('/.netlify/functions/coupon?list=1');
    if (!ok || !data.success) {
      container.innerHTML = `<div class="coupon-empty">${esc(data.message || 'Gutscheine konnten nicht geladen werden.')}</div>`;
      return;
    }
    const list = Array.isArray(data.list) ? data.list : [];
    if (!list.length) {
      container.innerHTML = '<div class="coupon-empty">Noch keine Mitarbeiter-Gutscheine vorhanden.</div>';
      return;
    }
    container.innerHTML = list.map(item => {
      const code = String(item.code || '');
      const date = item.createdAt ? new Date(item.createdAt).toLocaleDateString('de-DE') : '—';
      return `<article class="employee-coupon-row">
        <div class="employee-coupon-info">
          <strong>${esc(code)}</strong>
          <span>−${esc(item.discount)} € · ${esc(date)}</span>
          <em class="${item.redeemed ? 'coupon-used' : 'coupon-active'}">${item.redeemed ? 'Bereits eingelöst' : 'Einlösbar'}</em>
        </div>
        <div class="employee-coupon-actions">
          <button type="button" class="btn btn-ghost btn-sm" onclick="copyEmployeeCoupon('${esc(code)}')"><i class="fas fa-copy"></i><span>Kopieren</span></button>
          <button type="button" class="btn btn-danger-soft btn-sm" onclick="deleteEmployeeCoupon('${esc(code)}')"><i class="fas fa-trash"></i><span>Löschen</span></button>
        </div>
      </article>`;
    }).join('');
  } catch (e) {
    container.innerHTML = '<div class="coupon-empty">Verbindung fehlgeschlagen. Bitte erneut aktualisieren.</div>';
  }
}

async function copyEmployeeCoupon(code) {
  try {
    await navigator.clipboard.writeText(code);
    toast('Code kopiert: ' + code);
  } catch (_) {
    window.prompt('Gutscheincode kopieren:', code);
  }
}

async function deleteEmployeeCoupon(code) {
  if (!confirm(`Gutschein ${code} wirklich löschen? Er kann danach nicht mehr eingelöst werden.`)) return;
  try {
    const { ok, data } = await api('/.netlify/functions/coupon', 'POST', { action: 'delete', code });
    if (!ok || !data.success) {
      toast(data.message || 'Gutschein konnte nicht gelöscht werden.');
      return;
    }
    toast('Gutschein gelöscht: ' + code);
    await refreshCouponList();
  } catch (e) {
    if (e.message) toast(e.message);
  }
}

function renderPortalList() {
  const container = document.getElementById('pending-bookings-list');
  if (!container) return;
  let list = allBookings();
  if (portalFilter !== 'all') list = list.filter(b => b.status === portalFilter);
  if (list.length === 0) { container.innerHTML = '<div class="empty-msg">Keine Buchungen gefunden.</div>'; return; }

  list.sort((a, b) => (a.date + 'T' + a.time).localeCompare(b.date + 'T' + b.time));

  container.innerHTML = list.map(b => {
    const svc = b.service || (Array.isArray(b.services) ? b.services.map(s => `${s.name}${s.quantity > 1 ? ' x' + s.quantity : ''}`).join(', ') : '');
    const [y, m, d] = String(b.date).split('-');
    const formattedDate = `${d}.${m}.${y}`;
    const codes = (b.appliedDiscountCodes || []).map(c => typeof c === 'string' ? c : c.code).filter(Boolean);
    const discountInfo = codes.length ? `<div style="font-size:10px;color:#27ae60;margin-top:2px;">Rabatt: ${esc(codes.join(', '))}</div>` : '';
    const statusColor = b.status === 'confirmed' ? '#27ae60' : (b.status === 'declined' || b.status === 'cancelled' ? '#e74c3c' : 'var(--gold)');
    const statusText = (b.status === 'confirmed' ? 'Bestätigt' : (b.status === 'declined' ? 'Abgelehnt' : (b.status === 'cancelled' ? 'Von Kundin abgesagt' : 'Anfrage'))) + (b.attended ? ' · ✓ erschienen' : '') + (b.dur ? ' · ' + b.dur + ' Min.' : '');
    const contact = [
      b.phone ? `<a href="tel:${esc(b.phone)}"><i class="fas fa-phone"></i> ${esc(b.phone)}</a>` : '',
      b.email ? `<a href="mailto:${esc(b.email)}"><i class="fas fa-envelope"></i> ${esc(b.email)}</a>` : ''
    ].filter(Boolean).join(' &nbsp;·&nbsp; ');
    const id = esc(b.id);

    return `
      <div class="booking-item">
        <div class="booking-time">${esc(b.time)}</div>
        <div style="flex:1; min-width:0;">
          <div class="booking-name">${esc(b.name)}</div>
          <div class="booking-sub">${esc(formattedDate)}${b.total ? ' · ' + Number(b.total).toFixed(2).replace('.', ',') + ' €' : ''}</div>
          ${svc ? `<span class="booking-badge">${esc(svc)}</span>` : ''}
          ${contact ? `<div class="booking-contact">${contact}</div>` : ''}
          ${b.notes ? `<div class="booking-notes">${esc(b.notes)}</div>` : ''}
          <div style="font-size:9px; color:${statusColor}; margin-top:4px; font-weight:700; text-transform:uppercase; letter-spacing:0.05em;">Status: ${statusText}</div>
          ${discountInfo}
          <div style="display:flex;gap:0.4rem;flex-wrap:wrap;margin-top:0.5rem;align-items:center;">
            ${b.status !== 'confirmed' ? `<button class="btn btn-gold btn-sm" onclick="setStatus('${id}','confirmed')">Bestätigen</button>` : ''}
            ${b.status === 'confirmed' && !b.attended ? `<button class="btn btn-sm" onclick="markAttended('${id}')" title="Zahlung bar erhalten & Stempel vergeben">✓ Erschienen / bezahlt</button>` : ''}
            <button class="btn btn-ghost btn-sm" onclick="openBookingModal('${id}')" title="Bearbeiten"><i class="fas fa-edit"></i></button>
            ${b.status !== 'declined' ? `<button class="btn btn-ghost btn-sm" onclick="setStatus('${id}','declined')">Ablehnen</button>` : ''}
            <button class="btn btn-ghost btn-sm" style="color:#e74c3c; border-color:#e74c3c33;" onclick="deleteBooking('${id}')" title="Löschen"><i class="fas fa-trash"></i></button>
          </div>
        </div>
      </div>`;
  }).join('');
}

function renderFinancialSummary() {
  const confirmed = allBookings().filter(b => b.status === 'confirmed');
  let total = 0, lift3 = 0;
  confirmed.forEach(b => {
    total += parseFloat(b.total) || 0;
    (b.appliedDiscountCodes || []).forEach(c => { if (c) lift3 += Number(c.discount) || 0; });
  });
  const fmt = n => n.toFixed(2).replace('.', ',') + ' €';
  document.getElementById('total-revenue').textContent = fmt(total);
  document.getElementById('discount-losses').textContent = fmt(lift3);
  document.getElementById('net-revenue').textContent = fmt(total - lift3);
}

async function saveBooking(booking) {
  try {
    const { ok, data } = await api(API, 'POST', booking);
    if (!ok) { toast(data.message || 'Fehler beim Speichern.'); return false; }
    await refreshPortalData();
    return true;
  } catch (e) { if (e.message) toast(e.message); return false; }
}

async function setStatus(id, status) {
  const b = allBookings().find(x => x.id === id);
  if (!b) return;
  if (status === 'declined' && !confirm('Anfrage wirklich ablehnen?')) return;
  if (await saveBooking({ ...b, status })) toast(status === 'confirmed' ? 'Termin bestätigt' : 'Anfrage abgelehnt');
}

async function markAttended(id) {
  const b = allBookings().find(x => x.id === id);
  if (!b || !confirm('Termin als erschienen markieren (Barzahlung erhalten) und Stempel vergeben?')) return;
  if (await saveBooking({ ...b, attended: true })) toast('Stempel vergeben ✓');
}

async function deleteBooking(id) {
  if (!confirm('Buchung wirklich dauerhaft löschen?')) return;
  try {
    const { ok, data } = await api(API, 'POST', { action: 'delete', id });
    if (!ok) return toast(data.message || 'Fehler beim Löschen.');
    await refreshPortalData();
    toast('Buchung gelöscht');
  } catch (e) { if (e.message) toast(e.message); }
}

async function resetRevenue() {
  if (!confirm('Alle Buchungen und Einnahmen unwiderruflich löschen?')) return;
  try {
    const { ok, data } = await api(API, 'POST', { action: 'reset' });
    if (!ok) return toast(data.message || 'Fehler beim Zurücksetzen.');
    await refreshPortalData();
    toast('Alle Daten gelöscht');
  } catch (e) { if (e.message) toast(e.message); }
}

function addManualBooking() { openBookingModal(null); }

function openBookingModal(id, preDate, preTime) {
  editingId = id;
  const b = id ? allBookings().find(x => x.id === id) : null;
  document.getElementById('bm-title').textContent = b ? 'Termin bearbeiten' : 'Termin hinzufügen';
  document.getElementById('bm-name').value = b ? b.name : '';
  document.getElementById('bm-date').value = b ? b.date : (preDate || isoOf(new Date()));
  document.getElementById('bm-time').value = b ? b.time : (preTime || '10:00');
  document.getElementById('bm-phone').value = b ? (b.phone || '') : '';
  document.getElementById('bm-email').value = b ? (b.email || '') : '';
  document.getElementById('bm-notes').value = b ? (b.notes || '') : '';
  document.getElementById('bm-service').value = b ? (b.service || '') : '';
  document.getElementById('bm-total').value = b ? (b.total || 0) : '';
  document.getElementById('bm-status').value = b ? b.status : 'confirmed';
  document.getElementById('booking-modal').classList.add('open');
  setTimeout(() => document.getElementById('bm-name').focus(), 50);
}

function closeBookingModal() { document.getElementById('booking-modal').classList.remove('open'); }

async function saveBookingModal() {
  const name = document.getElementById('bm-name').value.trim();
  const date = document.getElementById('bm-date').value;
  const time = document.getElementById('bm-time').value;
  if (!name || !date || !time) return toast('Bitte Name, Datum und Uhrzeit ausfüllen.');

  const old = editingId ? allBookings().find(x => x.id === editingId) : null;
  const booking = {
    ...(old || {}),
    id: old ? old.id : `b_${Date.now()}_manual`,
    name, date, time,
    service: document.getElementById('bm-service').value.trim() || (old ? old.service : 'Manuelle Buchung'),
    phone: document.getElementById('bm-phone').value.trim(),
    email: document.getElementById('bm-email').value.trim(),
    notes: document.getElementById('bm-notes').value.trim(),
    total: parseFloat(document.getElementById('bm-total').value) || 0,
    status: document.getElementById('bm-status').value,
    createdAt: old ? old.createdAt : new Date().toISOString()
  };
  const btn = document.getElementById('bm-save');
  btn.disabled = true;
  const ok = await saveBooking(booking);
  btn.disabled = false;
  if (ok) { closeBookingModal(); toast('Gespeichert'); }
}

const PC_MONTHS = ['Januar','Februar','März','April','Mai','Juni','Juli','August','September','Oktober','November','Dezember'];
const PC_WD = ['Mo','Di','Mi','Do','Fr','Sa','So'];
const PC_WD_LONG = ['Sonntag','Montag','Dienstag','Mittwoch','Donnerstag','Freitag','Samstag'];
const PC_HOURS = { 0:['09:30','18:00'], 1:null, 2:['17:30','20:00'], 3:['16:00','18:00'], 4:null, 5:['09:30','16:00'], 6:['09:30','18:00'] };
const PC_ST = { pending:'Anfrage', confirmed:'Bestätigt', declined:'Abgelehnt' };
const pad2 = n => String(n).padStart(2, '0');
const isoOf = d => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const mondayOf = d => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
const fromIso = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const pcState = { view: 'month', y: new Date().getFullYear(), m: new Date().getMonth(), week: mondayOf(new Date()), sel: isoOf(new Date()),
  show: { pending: true, confirmed: true, declined: false } };
let pcSig = '', pcKnown = null;

const pcHolCache = {};
function pcHolidays(y) {
  if (pcHolCache[y]) return pcHolCache[y];
  const h = {}, fix = (d, m, n) => { h[`${y}-${pad2(m)}-${pad2(d)}`] = n; };
  fix(1,1,'Neujahr'); fix(1,5,'Tag der Arbeit'); fix(3,10,'Tag der Einheit'); fix(31,10,'Reformationstag'); fix(25,12,'1. Weihnachtstag'); fix(26,12,'2. Weihnachtstag');
  const a=y%19,b=y%4,c=y%7,k=Math.floor(y/100),p=Math.floor((13+8*k)/25),q=Math.floor(k/4),M=(15-p+k-q)%30,N=(4+k-q)%7,d=(19*a+M)%30,e=(2*b+4*c+6*d+N)%7;
  let day=22+d+e, mon=3; if (day>31) { day-=31; mon=4; }
  const es = new Date(y, mon-1, day), rel = (n, name) => { const t = new Date(es); t.setDate(t.getDate()+n); h[isoOf(t)] = name; };
  rel(-2,'Karfreitag'); rel(1,'Ostermontag'); rel(39,'Christi Himmelfahrt'); rel(50,'Pfingstmontag');
  return pcHolCache[y] = h;
}
const pcHoliday = iso => pcHolidays(+iso.slice(0, 4))[iso];
const pcIsClosed = iso => !PC_HOURS[fromIso(iso).getDay()] || !!pcHoliday(iso);

function pcByDate() {
  const map = {};
  allBookings().forEach(b => { if (!pcState.show[b.status]) return; (map[b.date] = map[b.date] || []).push(b); });
  Object.values(map).forEach(a => a.sort((x, y) => x.time.localeCompare(y.time)));
  return map;
}

function pcView(v) { pcState.view = v; if (v === 'week') pcState.week = mondayOf(fromIso(pcState.sel)); renderPortalCalendar(true); }
function pcStep(n) {
  if (pcState.view === 'month') { const d = new Date(pcState.y, pcState.m + n, 1); pcState.y = d.getFullYear(); pcState.m = d.getMonth(); }
  else { const w = new Date(pcState.week); w.setDate(w.getDate() + 7 * n); pcState.week = w; }
  renderPortalCalendar(true);
}
function pcToday() { const t = new Date(); pcState.y = t.getFullYear(); pcState.m = t.getMonth(); pcState.week = mondayOf(t); pcState.sel = isoOf(t); renderPortalCalendar(true); }
function pcSelect(iso) { pcState.sel = iso; const d = fromIso(iso); pcState.y = d.getFullYear(); pcState.m = d.getMonth(); renderPortalCalendar(true); }
function pcChip(s) { pcState.show[s] = !pcState.show[s]; renderPortalCalendar(true); }
function pcJumpPending() {
  const today = isoOf(new Date());
  const list = allBookings().filter(b => b.status === 'pending').sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const next = list.find(b => b.date >= today) || list[0];
  if (!next) return toast('Keine offenen Anfragen 🎉');
  pcState.show.pending = true; pcSelect(next.date);
  document.getElementById('pc-panel').scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function renderPortalCalendar(force) {
  const root = document.getElementById('pc-body'); if (!root) return;
  const sig = JSON.stringify(allBookings().map(b => [b.id, b.status, b.date, b.time, b.name, b.total, b.phone, b.notes]));
  if (!force && sig === pcSig) return;
  pcSig = sig;
  const all = allBookings(), today = isoOf(new Date()), by = pcByDate();
  const pend = all.filter(b => b.status === 'pending').length;
  const todayN = all.filter(b => b.date === today && b.status === 'confirmed').length;
  const ws = mondayOf(new Date()), we = new Date(ws); we.setDate(we.getDate() + 6);
  const weekN = all.filter(b => b.status === 'confirmed' && b.date >= isoOf(ws) && b.date <= isoOf(we)).length;
  document.getElementById('pc-kpis').innerHTML =
    `<div class="pc-kpi ${pend ? 'alert' : ''}" onclick="pcJumpPending()"><b>${pend}</b><span>Offene Anfragen</span></div>
     <div class="pc-kpi" onclick="pcSelect('${today}')"><b>${todayN}</b><span>Heute bestätigt</span></div>
     <div class="pc-kpi" onclick="pcView('week')"><b>${weekN}</b><span>Diese Woche</span></div>`;
  document.getElementById('pc-chips').innerHTML = ['pending','confirmed','declined'].map(s =>
    `<button class="pc-chip st-${s} ${pcState.show[s] ? 'on' : ''}" onclick="pcChip('${s}')"><i></i>${PC_ST[s]} (${all.filter(b => b.status === s).length})</button>`).join('');
  document.getElementById('pc-v-month').classList.toggle('on', pcState.view === 'month');
  document.getElementById('pc-v-week').classList.toggle('on', pcState.view === 'week');
  document.getElementById('pc-sound').style.opacity = localStorage.getItem('kb_pc_sound') === 'off' ? .4 : 1;
  root.innerHTML = pcState.view === 'month' ? pcMonthHtml(by, today) : pcWeekHtml(by, today);
  pcPanel(by);
}

function pcMonthHtml(by, today) {
  const { y, m } = pcState;
  document.getElementById('pc-label').textContent = PC_MONTHS[m] + ' ' + y;
  const first = new Date(y, m, 1), lead = (first.getDay() + 6) % 7, days = new Date(y, m + 1, 0).getDate();
  const cells = Math.ceil((lead + days) / 7) * 7, start = new Date(y, m, 1 - lead);
  let h = PC_WD.map(d => `<div class="pc-wd">${d}</div>`).join('');
  for (let i = 0; i < cells; i++) {
    const d = new Date(start); d.setDate(start.getDate() + i);
    const iso = isoOf(d), list = by[iso] || [], hol = pcHoliday(iso);
    const cls = ['pc-day', d.getMonth() !== m && 'other', pcIsClosed(iso) && 'closed', iso < today && 'past', iso === today && 'today', iso === pcState.sel && 'sel'].filter(Boolean).join(' ');
    h += `<div class="${cls}" onclick="pcSelect('${iso}')"><span class="pc-num">${d.getDate()}</span>${hol ? `<span class="pc-hol">${esc(hol)}</span>` : ''}
      ${list.slice(0, 2).map(b => `<span class="pc-pill st-${b.status}">${esc(b.time)}${esc(b.name)}</span>`).join('')}
      ${list.length > 2 ? `<div class="pc-more">+${list.length - 2} weitere</div>` : ''}
      <div class="pc-dots">${list.slice(0, 6).map(b => `<span class="pc-dot st-${b.status}"></span>`).join('')}</div></div>`;
  }
  return `<div class="pc-grid">${h}</div>`;
}

function pcWeekHtml(by, today) {
  const ws = pcState.week, days = [...Array(7)].map((_, i) => { const d = new Date(ws); d.setDate(d.getDate() + i); return d; });
  const we = days[6];
  document.getElementById('pc-label').textContent = `${ws.getDate()}. ${PC_MONTHS[ws.getMonth()].slice(0, 3)} – ${we.getDate()}. ${PC_MONTHS[we.getMonth()].slice(0, 3)} ${we.getFullYear()}`;
  let lo = 9, hi = 20;
  days.forEach(d => (by[isoOf(d)] || []).forEach(b => { const hr = parseInt(b.time); if (hr < lo) lo = hr; if (hr >= hi) hi = hr + 1; }));
  let h = '<div class="pc-wh" style="cursor:default"></div>' + days.map((d, i) => { const iso = isoOf(d);
    return `<div class="pc-wh ${iso === today ? 'today' : ''}" onclick="pcSelect('${iso}')">${PC_WD[i]}<b>${d.getDate()}</b></div>`; }).join('');
  for (let hr = lo; hr < hi; hr++) for (const mm of ['00', '30']) {
    const t = `${pad2(hr)}:${mm}`;
    h += `<div class="pc-wt">${t}</div>`;
    days.forEach(d => {
      const iso = isoOf(d), hrs = PC_HOURS[d.getDay()];
      const open = hrs && !pcHoliday(iso) && t >= hrs[0] && t < hrs[1];
      const evs = (by[iso] || []).filter(b => (b.time.slice(0, 2) + ':' + (parseInt(b.time.slice(3)) < 30 ? '00' : '30')) === t);
      h += `<div class="pc-wc ${open ? '' : 'closed'}" onclick="openBookingModal(null,'${iso}','${t}')" title="Neuer Termin ${t}">${evs.map(b =>
        `<div class="pc-ev st-${b.status}" onclick="event.stopPropagation();pcSelect('${iso}')" title="${esc(b.name)}">${esc(b.time)}${esc(b.name)}</div>`).join('')}</div>`;
    });
  }
  return `<div class="pc-wk-wrap"><div class="pc-wk">${h}</div></div>`;
}

function pcPhone(p) { let n = String(p || '').replace(/[^\d+]/g, '').replace(/^\+/, ''); if (n.startsWith('00')) n = n.slice(2); else if (n.startsWith('0')) n = '49' + n.slice(1); return n; }
function pcWa(id) {
  const b = allBookings().find(x => x.id === id); if (!b || !pcPhone(b.phone)) return toast('Keine Telefonnummer hinterlegt');
  const [y, m, d] = b.date.split('-'), when = `${d}.${m}.${y} um ${b.time} Uhr`;
  const msg = b.status === 'confirmed' ? `Hallo ${b.name}, dein Termin bei Kristina Beauty am ${when} ist bestätigt. Bis bald! 💄`
    : b.status === 'declined' ? `Hallo ${b.name}, leider kann ich deinen Wunschtermin am ${when} nicht anbieten. Magst du mir einen anderen Zeitpunkt nennen?`
    : `Hallo ${b.name}, deine Anfrage für ${when} ist bei mir angekommen. Ich melde mich in Kürze bei dir.`;
  window.open(`https://wa.me/${pcPhone(b.phone)}?text=${encodeURIComponent(msg)}`, '_blank');
}

function pcPanel(by) {
  const iso = pcState.sel, d = fromIso(iso), list = by[iso] || [], hol = pcHoliday(iso), hrs = PC_HOURS[d.getDay()];
  const info = hol ? `Feiertag: ${esc(hol)} – geschlossen` : (hrs ? `Öffnungszeiten ${hrs[0]} – ${hrs[1]} Uhr` : 'Ruhetag – geschlossen');
  document.getElementById('pc-panel').innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:.6rem;flex-wrap:wrap">
      <div><h3>${PC_WD_LONG[d.getDay()]}, ${d.getDate()}. ${PC_MONTHS[d.getMonth()]} ${d.getFullYear()}</h3><div class="pc-hint">${info} · ${list.length} Eintrag${list.length === 1 ? '' : 'e'}</div></div>
      <button class="btn btn-gold btn-sm" onclick="openBookingModal(null,'${iso}')"><i class="fas fa-plus"></i> Termin</button>
    </div>` + (list.length ? list.map(b => {
      const id = esc(b.id), svc = b.service || (Array.isArray(b.services) ? b.services.map(s => s.name).join(', ') : '');
      const codes = (b.appliedDiscountCodes || []).map(c => typeof c === 'string' ? c : c.code).filter(Boolean);
      return `<div class="pc-item st-${b.status}"><div class="pc-it-time">${esc(b.time)}</div><div style="flex:1;min-width:0">
        <div class="booking-name">${esc(b.name)} <span class="pc-badge">· ${PC_ST[b.status] || b.status}</span></div>
        ${svc ? `<span class="booking-badge">${esc(svc)}</span>` : ''}
        <div class="booking-sub">${b.total ? Number(b.total).toFixed(2).replace('.', ',') + ' €' : ''}${codes.length ? ' · Rabatt: ' + esc(codes.join(', ')) : ''}</div>
        ${(b.phone || b.email) ? `<div class="booking-contact">${b.phone ? `<a href="tel:${esc(b.phone)}"><i class="fas fa-phone"></i> ${esc(b.phone)}</a>` : ''}${b.phone && b.email ? ' · ' : ''}${b.email ? `<a href="mailto:${esc(b.email)}"><i class="fas fa-envelope"></i> ${esc(b.email)}</a>` : ''}</div>` : ''}
        ${b.notes ? `<div class="booking-notes">${esc(b.notes)}</div>` : ''}
        <div class="pc-acts">
          ${b.status !== 'confirmed' ? `<button class="btn btn-gold btn-sm" onclick="setStatus('${id}','confirmed')">Bestätigen</button>` : ''}
          ${b.status !== 'declined' ? `<button class="btn btn-ghost btn-sm" onclick="setStatus('${id}','declined')">Ablehnen</button>` : ''}
          <button class="btn btn-ghost btn-sm" onclick="openBookingModal('${id}')" title="Bearbeiten"><i class="fas fa-edit"></i></button>
          ${pcPhone(b.phone) ? `<button class="btn btn-ghost btn-sm" onclick="pcWa('${id}')" title="WhatsApp"><i class="fab fa-whatsapp"></i></button>` : ''}
          <button class="btn btn-ghost btn-sm" style="color:#e74c3c;border-color:#e74c3c33" onclick="deleteBooking('${id}')" title="Löschen"><i class="fas fa-trash"></i></button>
        </div></div></div>`; }).join('') : '<div class="pc-empty">Keine Einträge an diesem Tag (mit den gewählten Filtern).</div>');
}

function pcBeep() {
  if (localStorage.getItem('kb_pc_sound') === 'off') return;
  try { const c = new (window.AudioContext || window.webkitAudioContext)(), o = c.createOscillator(), g = c.createGain();
    o.frequency.value = 880; g.gain.setValueAtTime(.0001, c.currentTime); g.gain.exponentialRampToValueAtTime(.25, c.currentTime + .03);
    g.gain.exponentialRampToValueAtTime(.0001, c.currentTime + .6); o.connect(g); g.connect(c.destination); o.start(); o.stop(c.currentTime + .6); } catch (_) {}
}
function pcToggleSound() { localStorage.setItem('kb_pc_sound', localStorage.getItem('kb_pc_sound') === 'off' ? 'on' : 'off'); toast(localStorage.getItem('kb_pc_sound') === 'off' ? 'Ton aus' : 'Ton an'); pcBeep(); renderPortalCalendar(true); }
function pcDetectNew() {
  const pend = allBookings().filter(b => b.status === 'pending'), ids = new Set(pend.map(b => b.id));
  if (pcKnown) { const fresh = pend.filter(b => !pcKnown.has(b.id)); if (fresh.length) { pcBeep(); toast('Neue Anfrage von ' + fresh[0].name + (fresh.length > 1 ? ` (+${fresh.length - 1})` : '')); } }
  pcKnown = ids;
  document.title = (pend.length ? `(${pend.length}) ` : '') + 'Kristina Beauty – Mitarbeiterportal';
}

function pcExportIcs() {
  const list = allBookings().filter(b => b.status === 'confirmed' && b.date >= isoOf(new Date()));
  if (!list.length) return toast('Keine bestätigten Termine zum Exportieren');
  const f = (date, t) => date.replace(/-/g, '') + 'T' + t.replace(':', '') + '00';
  const esc2 = s => String(s || '').replace(/[\\;,]/g, '\\$&').replace(/\n/g, '\\n');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Kristina Beauty//Portal//DE'];
  list.forEach(b => { const end = new Date(fromIso(b.date)); end.setHours(parseInt(b.time) + 1, parseInt(b.time.slice(3)));
    lines.push('BEGIN:VEVENT', `UID:${b.id}@kristinabeauty`, `DTSTAMP:${f(isoOf(new Date()), '00:00')}`, `DTSTART:${f(b.date, b.time)}`,
      `DTEND:${f(isoOf(end), pad2(end.getHours()) + ':' + pad2(end.getMinutes()))}`, `SUMMARY:${esc2(b.name + (b.service ? ' – ' + b.service : ''))}`,
      `DESCRIPTION:${esc2([b.phone, b.notes].filter(Boolean).join(' | '))}`, 'END:VEVENT'); });
  lines.push('END:CALENDAR');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([lines.join('\r\n')], { type: 'text/calendar' }));
  a.download = 'kristina-beauty-termine.ics'; a.click(); toast(list.length + ' Termine exportiert');
}
