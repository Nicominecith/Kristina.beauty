# Kristina Beauty

Webseite + Buchungssystem + Mitarbeiterportal für das Beauty-Studio in Wedel.
Live: https://kristinabeauty.netlify.app · Instagram: [@kristina.beauty.kb](https://www.instagram.com/kristina.beauty.kb/)

Website von Nicominecith

## Struktur

```
.
├── public/                    ← wird veröffentlicht (Netlify publish)
│   ├── index.html             Kundenseite (Single-Page)
│   ├── employee_portal.html   Mitarbeiterportal
│   ├── sw.js · manifest.webmanifest · googlefef….html
│   ├── gallery/               gallery.json + Bilder (Vorher/Nachher, Zertifikate)
│   └── assets/
│       ├── css/   tailwind.css (Build) · main · extras · account · responsive · design (Designsystem Webseite) · portal · portal-theme · portal-v2 · portal-polish (Designsystem Portal)
│       ├── js/    main · extras · account · social · gutschein · tv
│       │   ├── i18n/     DE/EN/RU Übersetzungen (polish.js = überarbeitete Texte)
│       │   └── portal/   Skripte des Mitarbeiterportals
│       ├── img/   Logos, Icons, Fotos
│       └── media/ video.mp4 (Startseite)
├── netlify/
│   ├── functions/   account · bookings · coupon · customers · scheduled · social · verify-phone
│   └── lib/         shared · mail-i18n · loyalty · coupon-data
├── src/input.css · tailwind.config.js · package.json · netlify.toml
```

`npm run build` kompiliert Tailwind nach `public/assets/css/tailwind.css` (läuft auf Netlify automatisch).

## Geräte

- **Handy:** Burger-Menü, 16-px-Eingabefelder (kein Zoom), Safe-Areas, 44-px-Tippflächen.
- **Tablet:** Burger-Menü bis 1179 px, eigene Portal-Layouts (`portal-theme.css`).
- **PC:** volle Navigation.
- **TV:** ab 1600 px skaliert alles mit (bis 4K). Smart-TV-Browser (webOS, Tizen, Android TV …) werden erkannt (`tv.js`): Bedienung per Pfeiltasten + OK, deutlicher Fokusrahmen.

## Umgebungsvariablen (Netlify → Site configuration → Environment variables)

| Variable | Zweck |
|---|---|
| `PORTAL_PASSWORD` | Portal-Passwort (ohne Eintrag: `beauty2026` – bitte ändern!) |
| `GMAIL_USER` / `GMAIL_APP_PASSWORD` | Mailversand über Gmail (App-Passwort); Resend dient dann als Fallback |
| `RESEND_API_KEY` / `MAIL_FROM` | Mailversand über Resend, `MAIL_FROM` mit verifizierter Domain |
| `OWNER_EMAIL` | Empfänger interner Mails (Komma-getrennt) |
| `COPY_EMAIL` | Adressen mit BCC-Kopie jeder Kunden-Mail (`off` = aus; Codes/Passwort-Links ausgenommen) |
| `SITE_URL` | optional, z. B. `https://kristinabeauty.netlify.app` (Links in Mails) |
| `SESSION_SECRET` | optional, sonst automatisch erzeugt |
| `NUMVERIFY_API_KEY` | optional, Telefonnummern-Prüfung |

Zahlung: ausschließlich bar vor Ort.

## Funktionen

- **Buchung:** Live-Kalender (Feiertage Schleswig-Holstein), Warenkorb, Gutscheine, feste Behandlungsdauern, Warteliste, Verwaltung per Link `/?manage=TOKEN` (Absage/Umbuchung bis 24 h vorher), .ics-Export.
- **Treue:** 8 Stempel = 10 € Bonus, Freunde werben (5 € für beide), Geburtstagsgutschein (10 €), Gutschein-PDF.
- **Kundenkonto:** E-Mail + Passwort + 6-stelliger Mail-Code, Buchungsstatus, Profilbild, Nachrichten an Kristina (Chat beendbar), Termin erneut buchen.
- **Community:** Instagram-Stil mit Stories, Posts (Foto/Video bis 1:30 min und 30 MB, Musik, Behandlung aus Preisliste), Likes, Kommentare mit @Erwähnung, „Beautys“ statt Follower, Suche, Melden. Ohne Login ansehbar, Interagieren nur mit Login. Automatischer Filter für verbotene Begriffe (`isForbidden` in `netlify/lib/shared.js`).
- **Portal:** Terminkalender (Bestätigen/Ablehnen/Bearbeiten/Löschen, WhatsApp, Ton bei neuer Anfrage), Kundenkartei, Umsatz-Diagramme, Konten- und Community-Moderation, Gutscheine.
- **Mails:** Alle Status (angefragt/angenommen/abgelehnt) im gleichen Design, in der Sprache der Kundin.
- **Sonstiges:** PWA, Dark Mode, DE/EN/RU, Cookie-Banner (Google-Bewertungen, Instagram, TikTok erst nach Zustimmung), Datenschutzseite (bitte rechtlich prüfen lassen).
- **Vorher/Nachher + Zertifikate:** Bilder als WebP in `public/gallery/` ablegen und in `public/gallery/gallery.json` eintragen.

## Design & Texte (Überarbeitung)

- **Designsystem:** `assets/css/design.css` (Webseite) und `assets/css/portal-polish.css` (Portal) werden als letzte Stylesheets geladen. Farben, Radien und Schriften stehen oben in `:root` (Gold-Text `--gold-deep` ist für Lesbarkeit dunkler als das Flächen-Gold).
- **Schriften:** Cormorant Garamond (Überschriften) + Jost (Text).
- **Dark Mode:** echtes Schwarz (`#000`), helle Schrift. Wird über `html.dark` gesteuert; das Portal übernimmt die Wahl der Webseite.
- **Texte ändern:** Deutsche Texte stehen in `index.html`/`main.js`. Jede Änderung braucht eine passende Zeile in `assets/js/i18n/polish.js` (EN/RU), sonst bleibt der Text in anderen Sprachen deutsch.
- Die Rechtsklick-/Entwickler-Sperre wurde entfernt (kein echter Schutz, aber schlecht für Bedienung und Barrierefreiheit).
