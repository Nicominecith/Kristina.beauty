import { connectLambda, getStore } from '@netlify/blobs';
import { trFor, langOf, dateFor } from './mail-i18n.js';
export { trFor, langOf, dateFor };
import { timingSafeEqual, scryptSync, createHmac, randomBytes } from 'node:crypto';

// WICHTIG: Bei Netlify Functions im "handler"-Format muss Blobs mit dem
// Event verbunden werden. Ohne diesen Aufruf schlägt jedes Speichern/Lesen
// fehl ("The environment has not been configured to use Netlify Blobs").
export function init(event) {
    try { connectLambda(event); } catch (e) { /* lokal / schon konfiguriert */ }
}

// @netlify/blobs v8 erwartet den Store-Namen als erstes Argument.
// Ein Objekt wie { name, consistency } ist hier kein gültiger Store-Name.
export function store(name) {
    return getStore(String(name));
}

// Schreibvorgänge nicht automatisch zweimal ausführen: Ein erster Versuch
// könnte bereits erfolgreich gewesen sein, bevor ein nachgelagerter Fehler auftritt.
export async function withStore(name, run) {
    try {
        return await run(store(name));
    } catch (error) {
        console.error(`Netlify Blobs Fehler (${name}):`, error);
        return json({
            success: false,
            message: 'Datenspeicher momentan nicht erreichbar. Bitte erneut versuchen.',
            detail: String((error && error.message) || error).slice(0, 240)
        }, 500);
    }
}

export function json(body, status = 200) {
    return {
        statusCode: status,
        headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store',
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Headers': 'Content-Type, X-Portal-Key, Authorization',
            'Access-Control-Allow-Methods': 'GET, POST, OPTIONS'
        },
        body: JSON.stringify(body)
    };
}

export function parseBody(event) {
    try {
        const raw = event.isBase64Encoded ? Buffer.from(event.body || '', 'base64').toString() : (event.body || '{}');
        const parsed = JSON.parse(raw || '{}');
        return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
        return {};
    }
}

// ───────────────────────── Mitarbeiter-Zugang ─────────────────────────
// Ohne gespeicherte Zugangsdaten gilt PORTAL_PASSWORD (bzw. das Übergangs-Passwort).
// Sobald im Portal Account-Name/Passwort geändert wurden, liegen sie gehasht im Store "staff".
function envPassword() {
    return process.env.PORTAL_PASSWORD || 'beauty2026';
}
const safeEq = (x, y) => { const a = Buffer.from(String(x || '')), b = Buffer.from(String(y || '')); return a.length === b.length && timingSafeEqual(a, b); };

export function hashPw(pw, salt = randomBytes(16).toString('hex')) {
    return { salt, hash: scryptSync(String(pw), salt, 32).toString('hex') };
}
export const pwMatches = (pw, rec) => !!rec && !!rec.hash && safeEq(scryptSync(String(pw || ''), rec.salt, 32).toString('hex'), rec.hash);

export async function staffConfig() {
    try { return await store('staff').get('config', { type: 'json' }); } catch { return null; }
}

// Signierte Sitzungs-Tokens (Kunden + Mitarbeiter). Geheimnis: SESSION_SECRET oder automatisch im Store.
let _secret = null;
async function secret() {
    if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
    if (_secret) return _secret;
    const st = store('staff');
    let rec = await st.get('secret', { type: 'json' }).catch(() => null);
    if (!rec || !rec.v) { rec = { v: randomBytes(32).toString('hex') }; await st.setJSON('secret', rec); }
    return (_secret = rec.v);
}
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
export async function signToken(payload, ttlSec) {
    const body = b64({ ...payload, exp: Math.floor(Date.now() / 1000) + ttlSec });
    return `t1.${body}.${createHmac('sha256', await secret()).update(body).digest('base64url')}`;
}
export async function readToken(tok) {
    const m = /^t1\.([\w-]+)\.([\w-]+)$/.exec(String(tok || ''));
    if (!m) return null;
    if (!safeEq(createHmac('sha256', await secret()).update(m[1]).digest('base64url'), m[2])) return null;
    try { const p = JSON.parse(Buffer.from(m[1], 'base64url').toString()); return p.exp > Date.now() / 1000 ? p : null; } catch { return null; }
}

// Anmeldung: Mit gespeicherten Zugangsdaten sind Account-Name + Passwort nötig.
export async function staffLogin(username, password) {
    const cfg = await staffConfig();
    if (cfg && cfg.hash) {
        const nameOk = !cfg.username || String(username || '').trim().toLowerCase() === cfg.username.toLowerCase();
        return nameOk && pwMatches(password, cfg);
    }
    return safeEq(password, envPassword());
}
export async function staffToken() {
    const cfg = await staffConfig();
    return signToken({ r: 'staff', v: (cfg && cfg.updatedAt) || '0' }, 12 * 3600);
}
// Alt-Kompatibilität: reines Passwort (z. B. aus einer noch offenen Sitzung) wird weiter akzeptiert.
export async function passwordOk(candidate) {
    const cfg = await staffConfig();
    return cfg && cfg.hash ? pwMatches(candidate, cfg) : safeEq(candidate, envPassword());
}
export async function isAdmin(event) {
    const headers = event.headers || {};
    const key = headers['x-portal-key'] || headers['X-Portal-Key'] || '';
    if (String(key).startsWith('t1.')) {
        const p = await readToken(key);
        if (!p || p.r !== 'staff') return false;
        const cfg = await staffConfig();
        return String(p.v) === String((cfg && cfg.updatedAt) || '0');
    }
    return passwordOk(key);
}

// Einfaches Rate-Limit (Store "rl"): max Versuche pro Zeitfenster
export async function rateLimit(key, max, windowSec) {
    const st = store('rl'), k = 'k_' + String(key).toLowerCase().replace(/[^a-z0-9@._-]/g, '_').slice(0, 120);
    const now = Date.now();
    const rec = (await st.get(k, { type: 'json' }).catch(() => null)) || { n: 0, t: now };
    if (now - rec.t > windowSec * 1000) { rec.n = 0; rec.t = now; }
    rec.n++;
    await st.setJSON(k, rec).catch(() => {});
    return rec.n <= max;
}
export const clientIp = (event) => String((event.headers || {})['x-nf-client-connection-ip'] || (event.headers || {})['x-forwarded-for'] || 'ip').split(',')[0].trim();

// Öffnungszeiten (0 = Sonntag) – wie im Kalender im Frontend
export const HOURS = {
    0: ['09:30', '18:00'], 1: null, 2: ['17:30', '20:00'], 3: ['16:00', '18:00'],
    4: null, 5: ['09:30', '16:00'], 6: ['09:30', '18:00']
};

export function calendarKey(dateIso) {
    const [y, m, d] = String(dateIso).split('-').map(Number);
    return `${y}-${m - 1}-${d}`;
}

// ───────────────────────── Behandlungsdauern (Minuten) ─────────────────────────
// Feste Dauern pro Leistung → verhindert überlappende Termine.
const DUR_CAT = { 'Lashes Neuauflage': 150, 'Refill': 60, 'Liftings': 60, 'Permanent Make Up': 150, 'Facials': 60, 'Facials Pakete': 60, 'Remover': 60 };
const DUR_NAME = [
    [/1:1 Classic/i, 120], [/Mega Volume|Foxy/i, 180], [/Wimpern entfernen/i, 30],
    [/Refill bis 2/i, 60], [/Refill bis 3/i, 75], [/Refill bis 4/i, 90],
    [/Browlifting/i, 45], [/Korean/i, 90], [/Kombilifting/i, 90], [/^(Farbe|Shape|Shape & Farbe)$/i, 30],
    [/Kombibrows/i, 180], [/Microneedling 45/i, 45], [/Deluxe 70/i, 70], [/Lachs-DNA/i, 60], [/BB Glow Augenringe/i, 30],
    [/Kombipaket/i, 120]
];
export function serviceMinutes(cat, name) {
    for (const [re, m] of DUR_NAME) if (re.test(String(name || ''))) return m;
    return DUR_CAT[cat] || 60;
}
export function bookingDuration(services) {
    if (!Array.isArray(services) || !services.length) return 60;
    // Pakete (3er/6er) = nur 1 Sitzung pro Termin
    const sum = services.reduce((t, s) => t + serviceMinutes(s.cat, s.name) * (/\d+er Paket/i.test(s.name) ? 1 : Math.max(1, s.quantity || 1)), 0);
    return Math.max(15, Math.min(480, sum));
}
export const toMin = (t) => { const [h, m] = String(t).split(':').map(Number); return h * 60 + m; };
export const overlaps = (aTime, aDur, bTime, bDur) => toMin(aTime) < toMin(bTime) + bDur && toMin(bTime) < toMin(aTime) + aDur;
export const durOf = (b) => Number(b.dur) || bookingDuration(b.services);

// ───────────────────────── Zeit (Europe/Berlin) ─────────────────────────
export function berlinNow() {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
    }).formatToParts(new Date()).map(x => [x.type, x.value]));
    return { date: `${p.year}-${p.month}-${p.day}`, hour: +p.hour, minute: +p.minute, md: `${p.month}-${p.day}` };
}
// "Pseudo-UTC"-Minuten für Differenzen in Berlin-Ortszeit
export const berlinStamp = (date, time) => { const [y, m, d] = date.split('-').map(Number); const [h, mi] = time.split(':').map(Number); return Date.UTC(y, m - 1, d, h, mi) / 60000; };

// ───────────────────────── Tokens, Codes, Mail ─────────────────────────
export const newToken = () => randomBytes(12).toString('hex');
export const newCode = (prefix) => prefix + '-' + randomBytes(5).toString('base64').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 7).padEnd(7, 'X');
export const siteUrl = () => (process.env.SITE_URL || process.env.URL || 'https://kristinabeauty.netlify.app').replace(/\/$/, '');
export const manageLink = (token) => `${siteUrl()}/?manage=${token}`;
export const escHtml = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const deDate = (iso) => { const [y, m, d] = String(iso).split('-'); return `${d}.${m}.${y}`; };

// Mailversand über Resend (RESEND_API_KEY). Ohne Key: stiller Skip, nichts bricht.
// Env: RESEND_API_KEY, MAIL_FROM (verifizierte Absenderadresse), OWNER_EMAIL (Kristina)
// E-Mail-Layout im Design der Buchungsbestätigung (emails/buchungsanfrage.html)
// Kopie aller Mails an Kristina (BCC). Über die Netlify-Variable COPY_EMAIL änderbar; "off" schaltet es ab.
const DEFAULT_TEAM = 'kristina.beauty.kb@gmail.com,nicominecith534@gmail.com';
const mailList = (v) => [...new Set(String(v || '').split(/[,;\s]+/).map(x => x.trim()).filter(x => x.includes('@')))];
// Kopie (BCC) aller Kunden-Mails an das Team. COPY_EMAIL änderbar (mehrere mit Komma); "off" schaltet ab.
export const COPY_EMAIL = () => { const v = (process.env.COPY_EMAIL || DEFAULT_TEAM).trim(); return v.toLowerCase() === 'off' ? '' : mailList(v).join(','); };
// Empfänger interner Mails (neue Termine, Tagesübersicht, Nachrichten, Meldungen): Kristina UND Nico. OWNER_EMAIL änderbar (mehrere mit Komma).
export const ownerEmail = () => mailList(process.env.OWNER_EMAIL || DEFAULT_TEAM).join(',');
const logoUrl = () => `${siteUrl()}/assets/img/logo.png`;   // Logo der Website (PNG, wird in der Mail als rundes Profilbild gezeigt)
export function mailShell(title, lead, bodyHtml, note = 'Du erhältst diese E-Mail, weil du dich bei Kristina Beauty registriert oder angemeldet hast.', lang = 'de') {
    const t = trFor(lang);
    return `<div style="font-family:'Helvetica Neue',Arial,sans-serif;background:#f8f5f2;padding:40px 12px;color:#555;line-height:1.7;">
<div style="max-width:650px;margin:0 auto;background:#ffffff;border-radius:18px;overflow:hidden;box-shadow:0 8px 30px rgba(0,0,0,0.06);">
<div style="background:#faf3ef;background:linear-gradient(135deg,#faf3ef,#fdfaf8);padding:44px 24px;text-align:center;border-bottom:1px solid #f2ebe6;">
<img src="${logoUrl()}" alt="Kristina Beauty" width="88" height="88" style="display:block;margin:0 auto 18px;width:88px;height:88px;border-radius:50%;background:#ffffff;border:3px solid #ffffff;box-shadow:0 4px 16px rgba(180,151,125,0.35);object-fit:cover;">
<div style="font-size:13px;letter-spacing:4px;color:#b4977d;text-transform:uppercase;margin-bottom:10px;">Kristina Beauty</div>
<h1 style="margin:0;color:#333;font-weight:300;font-size:26px;">${title}</h1>
${lead ? `<p style="margin:15px auto 0;max-width:500px;color:#777;font-size:15px;">${lead}</p>` : ''}
</div>
<div style="padding:38px 28px;font-size:15px;">${bodyHtml}
<div style="margin-top:36px;"><p style="margin-bottom:5px;">${t('Herzliche Grüße')}</p><p style="margin:0;font-size:18px;font-weight:600;color:#333;">Kristina Hofmann</p><p style="margin-top:4px;color:#999;">Kristina Beauty</p></div>
</div>
<div style="background:#faf7f4;border-top:1px solid #f1ebe6;padding:26px;text-align:center;">
<div style="font-size:15px;font-weight:600;color:#333;">Kristina Beauty</div>
<div style="margin-top:8px;color:#777;font-size:13px;">Werkstraße 10 · 22880 Wedel</div>
<div style="margin-top:14px;color:#aaa;font-size:12px;line-height:1.6;">${t(note)}</div>
</div></div></div>`;
}

// Mailversand über Resend (RESEND_API_KEY). Ohne Key: stiller Skip, nichts bricht.
// Env: RESEND_API_KEY, MAIL_FROM (verifizierte Absenderadresse), OWNER_EMAIL (Kristina)
// opts: { title, lead, note, noCopy } – Überschrift/Einleitung/Fußzeile im Mail-Design; noCopy = keine Kopie an Kristina (Codes, Passwort-Links)
// Versandweg 1: Gmail/SMTP (GMAIL_USER + GMAIL_APP_PASSWORD) – braucht KEINE eigene Domain, geht an alle Kundinnen.
// Versandweg 2: Resend (RESEND_API_KEY + MAIL_FROM mit verifizierter Domain). Ist beides gesetzt, wird Gmail zuerst genutzt, Resend ist Fallback.
async function sendViaSmtp(to, bcc, subject, html) {
    const user = (process.env.GMAIL_USER || process.env.SMTP_USER || '').trim();
    const pass = (process.env.GMAIL_APP_PASSWORD || process.env.SMTP_PASS || '').replace(/\s+/g, '');
    if (!user || !pass) return null;   // nicht konfiguriert
    try {
        const nodemailer = (await import('nodemailer')).default;
        const host = process.env.SMTP_HOST || 'smtp.gmail.com', port = Number(process.env.SMTP_PORT || 465);
        const tr = nodemailer.createTransport({ host, port, secure: port === 465, auth: { user, pass } });
        await tr.sendMail({ from: process.env.SMTP_FROM || `Kristina Beauty <${user}>`, to, ...(bcc.length ? { bcc } : {}), subject, html });
        return true;
    } catch (e) { console.error('SMTP Fehler', e && e.message ? e.message : e); return false; }
}
async function sendViaResend(to, bcc, subject, html) {
    const key = process.env.RESEND_API_KEY;
    if (!key) return null;
    try {
        const r = await fetch('https://api.resend.com/emails', {
            method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ from: process.env.MAIL_FROM || 'Kristina Beauty <onboarding@resend.dev>', to, ...(bcc.length ? { bcc } : {}), subject, html })
        });
        if (!r.ok) console.error('Resend Fehler', r.status, await r.text().catch(() => ''));
        return r.ok;
    } catch (e) { console.error('Resend Fehler', e); return false; }
}
// opts: { title, lead, note, noCopy } – Überschrift/Einleitung/Fußzeile im Mail-Design; noCopy = keine Kopie an Kristina (Codes, Passwort-Links)
export async function sendMail(to, subject, bodyHtml, opts = {}) {
    const tos = mailList(Array.isArray(to) ? to.join(',') : to);
    if (!tos.length) return false;
    const lower = tos.map(x => x.toLowerCase());
    const bccList = opts.noCopy ? [] : mailList(COPY_EMAIL()).filter(x => !lower.includes(x.toLowerCase()));
    const html = mailShell(opts.title || subject, opts.lead || '', bodyHtml, opts.note || 'Zahlung erfolgt bar vor Ort.', opts.lang);
    const a = await sendViaSmtp(tos, bccList, subject, html);
    if (a === true) return true;
    const b = await sendViaResend(tos, bccList, subject, html);
    if (a === null && b === null) console.error('Mail nicht verschickt: weder GMAIL_USER/GMAIL_APP_PASSWORD noch RESEND_API_KEY gesetzt');
    return b === true;
}

// Bestätigungscode (Registrierung / Anmeldung)
export const sendCodeMail = (to, name, code, kind, lang) => { const t = trFor(lang); return sendMail(to, `${t('Dein Bestätigungscode:')} ${code}`,
    `<p style="margin-top:0;font-size:16px;color:#333;">${t('Hallo')} <strong>${escHtml(name || '')}</strong>,</p>
<p>${kind === 'register' ? t('um dein Konto zu erstellen, gib bitte diesen Code ein:') : t('um dich anzumelden, gib bitte diesen Code ein:')}</p>
<div style="background:#faf8f6;border:1px solid #f1ebe6;border-radius:12px;padding:24px;margin:28px 0;text-align:center;">
<div style="font-size:13px;color:#999;margin-bottom:8px;">${t('Dein Code')}</div>
<div style="font-size:38px;letter-spacing:10px;font-weight:600;color:#b4977d;font-family:'Courier New',monospace;">${code}</div></div>
<div style="background:#fffaf6;border-left:4px solid #d4b08c;padding:16px 18px;border-radius:8px;"><strong style="color:#333;">${t('Wichtig')}</strong>
<p style="margin:8px 0 0;color:#666;">${t('Der Code ist <b>5 Minuten</b> gültig. Gib ihn niemandem weiter. Hast du das nicht angefragt, ignoriere diese Mail einfach.')}</p></div>`,
    { title: kind === 'register' ? t('Willkommen bei Kristina Beauty') : t('Dein Anmelde-Code'), lead: t('Dein persönlicher Bestätigungscode ist da.'), note: t('Du erhältst diese E-Mail, weil mit dieser Adresse ein Konto erstellt oder eine Anmeldung gestartet wurde.'), noCopy: true, lang }); };
export const btn = (href, label) => `<p><a href="${href}" style="display:inline-block;background:#C5A880;color:#fff;text-decoration:none;padding:12px 22px;border-radius:30px;font-size:13px;letter-spacing:.1em">${label}</a></p>`;

// ───────── Buchungs-Mails (Design wie emails/buchungsanfrage.html) ─────────
// kind: received (Anfrage eingegangen) · confirmed (ANGENOMMEN) · declined (ABGELEHNT) · cancelled (abgesagt) · reminder
const STATUS_BADGE = {
    received: ['Angefragt', '#8a6a00', '#fff4d6'],
    confirmed: ['Angenommen ✓', '#2a6b22', '#e3f4df'],
    declined: ['Abgelehnt', '#a2342a', '#fbe4e1'],
    cancelled: ['Abgesagt', '#a2342a', '#fbe4e1'],
    reminder: ['Erinnerung', '#51427f', '#ece8f6']
};
const eur = (n) => Number(n || 0).toFixed(2).replace('.', ',') + ' €';
function serviceLines(b) {
    if (Array.isArray(b.services) && b.services.length) {
        return b.services.map(x => `${Number(x.quantity) > 1 ? x.quantity + '× ' : ''}${escHtml(x.name)}`).join('<br>');
    }
    return escHtml(b.service || '–');
}
function bookingCard(kind, b, t) {
    const [label0, fg, bg] = STATUS_BADGE[kind] || STATUS_BADGE.received, label = t(label0);
    const row = (k, v) => `<tr><td style="padding:8px 0;color:#777;">${k}</td><td style="padding:8px 0;text-align:right;color:#333;font-weight:500;">${v}</td></tr>`;
    return `<div style="text-align:center;margin:0 0 26px;"><span style="display:inline-block;background:${bg};color:${fg};border-radius:30px;padding:7px 18px;font-size:12px;font-weight:700;letter-spacing:2px;text-transform:uppercase;">${label}</span></div>
<div style="background:#faf8f6;border:1px solid #f1ebe6;border-radius:12px;padding:25px;margin:0 0 30px;">
<div style="font-size:18px;font-weight:600;color:#333;margin-bottom:20px;">📅 ${t(kind === 'received' ? 'Dein Wunschtermin' : 'Dein Termin')}</div>
<table style="width:100%;border-collapse:collapse;">${row(t('Datum'), dateFor(b.date, b.lang))}${row(t('Uhrzeit'), (escHtml(b.time) + ' ' + t('Uhr')).trim())}</table></div>
<div style="margin-bottom:30px;"><div style="font-size:18px;font-weight:600;color:#333;margin-bottom:15px;">✨ ${t(kind === 'received' ? 'Gewählte Behandlung' : 'Behandlung')}</div>
<div style="background:#fff;border:1px solid #f1ebe6;border-radius:12px;padding:20px;">
<div style="font-size:16px;color:#333;font-weight:500;margin-bottom:15px;">${serviceLines(b)}</div>
<div style="margin-top:15px;"><div style="font-weight:600;color:#666;margin-bottom:6px;">${t('Anmerkungen')}</div><div style="color:#777;">${b.notes ? escHtml(b.notes).replace(/\n/g, '<br>') : '–'}</div></div>
<div style="margin-top:20px;padding-top:20px;border-top:1px solid #f1ebe6;text-align:right;"><span style="font-size:13px;color:#999;">${t(kind === 'received' ? 'Voraussichtlicher Preis' : 'Preis')}</span>
<div style="font-size:24px;color:#b4977d;font-weight:600;">${eur(b.total)}</div></div></div></div>
<div style="background:#faf8f6;border-radius:12px;padding:18px 20px;margin-bottom:30px;"><span style="font-weight:600;color:#333;">💳 ${t('Gewählte Zahlungsart:')}</span> <span style="color:#666;">${t('Barzahlung vor Ort')}</span></div>`;
}
const infoBox = (title, text) => `<div style="background:#fffaf6;border-left:4px solid #d4b08c;padding:18px 20px;border-radius:8px;margin-bottom:30px;"><strong style="color:#333;">${title}</strong><p style="margin:10px 0 0;color:#666;">${text}</p></div>`;
const hello = (b, t) => `<p style="margin-top:0;font-size:16px;color:#333;">${t('Hallo')} <strong>${escHtml(b.name)}</strong>,</p>`;

export function bookingMail(kind, b) {
    const lang = langOf(b.lang), t = trFor(lang), L = (x) => t(x);
    const manage = b.token ? `<p style="font-size:13px;margin-bottom:0;">${L('Termin absagen oder verschieben:')}</p>${btn(manageLink(b.token), L('Termin verwalten'))}` : '';
    const card = bookingCard(kind, b, t), hi = hello(b, t);
    const book = (label) => btn(siteUrl() + '/#booking', L(label));
    const o = (title, lead, note) => ({ title: L(title), lead: L(lead), note: L(note), lang });
    const T = {
        received: [L('Deine Terminanfrage ist eingegangen'),
            `${hi}<p>${L('vielen Dank für dein Vertrauen und dein Interesse an einer Behandlung bei <strong>Kristina Beauty</strong>. Wir freuen uns sehr über deine Anfrage und werden deinen Wunschtermin schnellstmöglich prüfen.')}</p><p>${L('Nachfolgend findest du noch einmal alle Details deiner Anfrage:')}</p>${card}${infoBox(L('Wie geht es weiter?'), L('Wir prüfen nun die Verfügbarkeit deines Wunschtermins und senden dir anschließend eine persönliche Terminbestätigung mit allen wichtigen Informationen zu.'))}<p>${L('Solltest du zwischenzeitlich Fragen haben, kannst du uns jederzeit kontaktieren.')}</p>${manage}`,
            o('Vielen Dank für deine Buchungsanfrage', 'Deine Anfrage ist erfolgreich bei uns eingegangen und wird nun persönlich geprüft.', 'Du erhältst diese E-Mail, weil über unsere Website eine Buchungsanfrage gestellt wurde.')],
        confirmed: [L('Dein Termin ist bestätigt ✓'),
            `${hi}<p>${L('wir haben deinen Wunschtermin bei <strong>Kristina Beauty</strong> <strong style="color:#2a6b22;">angenommen</strong>. Wir freuen uns auf dich!')}</p>${card}${infoBox(L('Gut zu wissen'), L('Bitte bring den Betrag passend in bar mit – die Zahlung erfolgt direkt im Studio vor der Behandlung. Falls du den Termin nicht wahrnehmen kannst, sage ihn bitte bis spätestens 24 Stunden vorher ab.'))}${manage}`,
            o('Dein Termin wurde angenommen', 'Wir haben deinen Wunschtermin bestätigt – alle Details findest du unten.', 'Du erhältst diese E-Mail, weil dein Termin bei Kristina Beauty bestätigt wurde.')],
        declined: [L('Zu deiner Terminanfrage'),
            `${hi}<p>${L('vielen Dank für dein Interesse an einer Behandlung bei <strong>Kristina Beauty</strong>. Leider können wir deinen Wunschtermin <strong style="color:#a2342a;">nicht annehmen</strong>.')}</p>${card}${infoBox(L('Wie geht es weiter?'), L('Gerne findest du mit uns einen anderen Termin: Wähle einfach einen neuen Wunschtermin auf unserer Website oder schreib uns direkt – wir helfen dir gern weiter.'))}${book('Neuen Termin anfragen')}<p>${L('Wir hoffen, dich bald bei uns begrüßen zu dürfen.')}</p>`,
            o('Dein Wunschtermin ist leider nicht möglich', 'Deine Anfrage wurde von uns geprüft und leider abgelehnt.', 'Du erhältst diese E-Mail, weil über unsere Website eine Buchungsanfrage gestellt wurde.')],
        reminder: [L('Erinnerung: Dein Termin morgen'),
            `${hi}<p>${L('wir erinnern dich an deinen Termin in ca. 24 Stunden bei <strong>Kristina Beauty</strong>.')}</p>${card}${manage}`,
            o('Bis morgen!', 'Eine kleine Erinnerung an deinen Termin.', 'Du erhältst diese E-Mail als Erinnerung an deinen Termin bei Kristina Beauty.')],
        cancelled: [L('Dein Termin wurde abgesagt'),
            `${hi}<p>${L('dein Termin bei <strong>Kristina Beauty</strong> wurde abgesagt.')}</p>${card}${book('Neuen Termin buchen')}`,
            o('Dein Termin wurde abgesagt', 'Hier noch einmal die Details des abgesagten Termins.', 'Du erhältst diese E-Mail, weil ein Termin bei Kristina Beauty abgesagt wurde.')]
    };
    return T[kind];
}

// Warteliste: informiert alle, die für diesen Tag eingetragen sind, sobald etwas frei wird
export async function notifyWaitlist(s, date) {
    const { blobs } = await s.list({ prefix: 'w/' });
    for (const bl of blobs) {
        const w = await s.get(bl.key, { type: 'json' }).catch(() => null);
        if (!w || w.date !== date || w.notified) continue;
        const t = trFor(w.lang), lang = langOf(w.lang);
        const ok = await sendMail(w.email, t('Ein Termin ist frei geworden!'),
            `<p>${t('Hallo')} ${escHtml(w.name)}, ${lang === 'de' ? 'am ' : lang === 'en' ? 'on ' : ''}${dateFor(date, lang)} ${t('ist ein Termin frei geworden. Wer zuerst bucht, bekommt ihn:')}</p>${btn(siteUrl() + '/#booking', t('Jetzt buchen'))}`, { lang });
        if (ok) await s.setJSON(bl.key, { ...w, notified: new Date().toISOString() });
    }
}


// ───────────────────────── Community: Inhaltsfilter ─────────────────────────
// Blockt rechtsextreme / hasserfüllte Begriffe in Bio, Links, Namen, Captions und Hashtags.
// Liste unten einfach erweitern. Erkennt auch Schreibweisen wie "N4zi", "n.a.z.i" oder "Hei1 Hitler".
const LEET = { '@': 'a', '$': 's', '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '!': 'i' };
const normText = (t) => String(t || '').toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .replace(/[@$013457!]/g, (c) => LEET[c]);
// Einzelne Wörter (Wortanfang genügt, z. B. "hitlergruss")
const BAD_PREFIX = ['hitler', 'neonazi', 'nazismus', 'hakenkreuz', 'swastika', 'untermensch', 'judensau', 'nsdap', 'rassenhygiene', 'volkstod', 'umvolkung'];
// Ganze Wörter (damit z. B. Namen wie "Nazir" nicht fälschlich geblockt werden)
const BAD_EXACT = new Set(['nazi', 'nazis', 'naziland', 'nazigruss', 'nazipack', 'nazischwein', 'faschos']);
// Ohne Leer-/Sonderzeichen geprüft (fängt "sieg heil", "w.h.i.t.e power")
const BAD_SQUASHED = ['siegheil', 'heilhitler', 'whitepower', 'whitepride', 'judenfrei', 'auslaenderraus', 'blutundboden', 'reichsbuerger',
    'holocaustleugn', 'auschwitzluege', 'sskaputt', 'adolfhitler', 'nationalsozialis', 'arischerasse', 'herrenrasse', 'fuehrergeburtstag', 'heilnazi'];
export function isForbidden(...parts) {
    const raw = parts.flat().map((x) => String(x ?? '')).join(' \n ');
    if (/(^|\D)(14\s*[\/\-_.]?\s*88|1488)(\D|$)/.test(raw) || /\b88\s*heil|heil\s*88\b/i.test(raw)) return true;
    const n = normText(raw);
    const tokens = n.split(/[^a-z]+/).filter(Boolean);
    if (tokens.some((t) => BAD_EXACT.has(t) || BAD_PREFIX.some((w) => t.startsWith(w)))) return true;
    if (/(^|[^a-z])n[^a-z]{1,2}a[^a-z]{1,2}z[^a-z]{1,2}i([^a-z]|$)/.test(n)) return true;   // n.a.z.i
    const squashed = n.replace(/[^a-z]/g, '');
    return BAD_SQUASHED.some((w) => squashed.includes(w));
}
export const FORBIDDEN_MSG = 'Dieser Inhalt verstößt gegen unsere Community-Regeln (extremistische oder hasserfüllte Inhalte) und kann nicht gespeichert werden.';

// ───────────────────────── Community: öffentliche IDs, Bild-Signaturen, Aufräumen ─────────────────────────
// Öffentliche Profil-ID (pid): fest aus der Konto-ID + Geheimnis berechnet (HMAC) – enthält NICHT die E-Mail-Adresse
// und ist bei parallelen Anfragen immer gleich. Index "x/<pid>" im Store "accounts" (idempotent).
export async function pidOf(id) {
    return createHmac('sha256', await secret()).update('pid:' + id).digest('hex').slice(0, 16);
}
const _pidSeen = new Set();
export async function ensurePid(accStore, a) {
    const pid = await pidOf(a.id);
    if (!_pidSeen.has(pid)) {
        if (!(await accStore.get('x/' + pid).catch(() => null))) await accStore.set('x/' + pid, a.id);
        _pidSeen.add(pid);
    }
    a.pid = pid;
    return pid;
}
export async function accountByPid(accStore, pid) {
    if (!/^[a-f0-9]{16}$/.test(String(pid || ''))) return null;
    const aid = await accStore.get('x/' + pid).catch(() => null);
    if (!aid) return null;
    const a = await accStore.get('u/' + aid, { type: 'json' }).catch(() => null);
    if (!a || (await pidOf(a.id)) !== pid) return null;
    a.pid = pid;
    return a;
}
// Bild-URLs werden signiert (12-h-Fenster, bleibt dadurch cachebar), weil <img> keinen Login-Header senden kann.
const sigBucket = () => Math.floor(Date.now() / 43200000);
const sigFor = async (key, b) => createHmac('sha256', await secret()).update('asset:' + key + ':' + b).digest('base64url').slice(0, 22);
export const signAsset = async (key) => sigFor(key, sigBucket());
export async function assetOk(key, sig) {
    const b = sigBucket();
    return safeEq(sig, await sigFor(key, b)) || safeEq(sig, await sigFor(key, b - 1));
}
// Löscht Posts, Bilder und Folge-Beziehungen eines Kontos (bei Konto löschen / Mitarbeiter löscht Konto)
export async function purgeSocial(a) {
    if (!a) return;
    try {
        a = { ...a, pid: await pidOf(a.id) };
        const s = store('social');
        const { blobs } = await s.list({ prefix: 'p/' });
        for (const b of blobs) {
            if (b.key.slice(2).split('_')[1] !== a.pid) continue;
            const pv = await s.get(b.key, { type: 'json' }).catch(() => null);
            if (pv && pv.video && /^[a-f0-9]{24}$/.test(pv.video.vid || '')) { for (let k = 0; k < (pv.video.n || 0); k++) await s.delete(`v/${pv.video.vid}/${k}`).catch(() => {}); await s.delete('vm/' + pv.video.vid).catch(() => {}); }
            await s.delete(b.key).catch(() => {}); await s.delete('i/' + b.key.slice(2)).catch(() => {}); await s.delete('c/' + b.key.slice(2)).catch(() => {});
        }
        const mine = await s.get('f/' + a.pid, { type: 'json' }).catch(() => null);
        if (mine) {
            for (const o of mine.following || []) { const d = await s.get('f/' + o, { type: 'json' }).catch(() => null); if (d) { d.followers = (d.followers || []).filter((x) => x !== a.pid); await s.setJSON('f/' + o, d); } }
            for (const o of mine.followers || []) { const d = await s.get('f/' + o, { type: 'json' }).catch(() => null); if (d) { d.following = (d.following || []).filter((x) => x !== a.pid); await s.setJSON('f/' + o, d); } }
            await s.delete('f/' + a.pid).catch(() => {});
        }
        await store('accounts').delete('x/' + a.pid).catch(() => {});
    } catch (e) { console.error('purgeSocial', e); }
}
