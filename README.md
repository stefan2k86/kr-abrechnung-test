# KR-Abrechnung

Kleine Browser-App für den Finanzwart: erzeugt nach einem Schwimm-Wettkampf die
**Auszahlungsliste** (Aufwandsentschädigung für Kampfrichter, Schiedsrichter,
Protokoll/Auswerter/Starter/Sprecher, Orga-Team und Läufer) im LSV-Sachsen-Layout,
inkl. Unterschrift auf dem Tablet.

- Läuft komplett im Browser. **Keine Daten verlassen das Gerät.** Kein Server, kein Login.
- Automatische Sicherung im Browser; zur Weitergabe an eine Vertretung eine **Projektdatei** speichern.
- Vanilla JavaScript, kein Build-Schritt. Bibliotheken (`pdf.js`, `pdf-lib`) liegen unter `lib/`.

## Bedienung

1. **Start** – neue Abrechnung beginnen oder Projektdatei laden.
2. **Veranstaltung** – zuerst das Meldeergebnis-PDF einlesen (legt den Wettkampf mit Abschnitten
   und Zeiten an), dann die Meldeliste-CSV (Personen und Rollen).
   Alle Werte sind danach editierbar. Hier auch die Sätze prüfen (inkl. der 3 Läufer-Stufen)
   und die **verantwortliche Person** („Geprüft durch") eintragen.
3. **Personen** – Meldeliste-CSV einlesen. Je Person und Abschnitt „im Einsatz" + **Rolle** prüfen
   bzw. wählen. Die Spalten werden über ihre Überschrift erkannt („Name" plus „Verein" oder
   „Position"). Hat die Liste eine Spalte „Position" (SCH, ST, SPR, PKF, AW, SR, ZNO, ZN, ZR, WR),
   werden die Rollen gesetzt. **Platzhalter** bekommen ihren Namen über „Namen eintragen".
   Erneutes Einlesen ersetzt alle CSV-Personen samt Handänderungen und Unterschriften.
   Orga/Läufer über „+ Person" ergänzen (Verein/Hinweis ist mit „USV TU Dresden" vorbelegt,
   überschreibbar). Abgemeldete sind vorab abgehakt. Hier auch den **Sachbearbeiter Meldeverfahren** wählen.
4. **Prüfen** – Beträge je Person mit Aufschlüsselung, Gesamtsumme, Warnungen.
   Darunter der **Bargeldbedarf**: benötigte Scheine (höchstens 50 €) und Münzen,
   je Person gestückelt und addiert.
5. **Auszahlung** – je Person mit dem Finger/Stift auf dem Tablet unterschreiben.
6. **Export** – Auszahlungsliste als PDF herunterladen; Projektdatei speichern.
   Vor dem Erzeugen des PDF zeichnet die verantwortliche Person die Prüfung digital
   gegen (die Unterschrift bleibt im Projekt und erscheint unten auf der Liste).
   Der Gegenzeichnungs-Dialog zeigt zuerst die **Prüfung** (Fehler/Warnungen, u. a.
   Personen mit 0 €, Rollen ohne Satz, leere Kopfdaten) und eine **Vorschau** der
   Liste. Bei Fehlern ist die Unterschrift erst nach ausdrücklicher Bestätigung
   möglich; entstehen nach dem Unterschreiben neue Fehler, geht der Export erneut
   durch die Prüfung.
   Die Spalte „Abschnitt / Funktion / EUR" listet je Abschnitt das Funktions-**Kürzel**
   (SCH, SR, ZN, L1, SB … siehe `js/rates.js`) und den Betrag dieses Abschnitts;
   die Spalte „Betrag" ist die Gesamtsumme der Person.

## Rechenregeln (Kurzfassung)

Betrag je Abschnitt (Rolle mit Grundsatz **G** / Maximalsatz **M**), Dauer *d* = Abschnittsende − Beginn (brutto):

| Dauer *d* | Betrag |
|---|---|
| ≤ 120 min | 1 × G |
| 121–180 min | 1 × M |
| 181–260 min | 2 × G |
| > 260 min | 3 × G |

Fehlen Beginn oder Ende eines Abschnitts, ist der zeitabhängige Betrag **0 €**
(Pauschalen und der Sachbearbeiter-Zuschlag bleiben).

- Läufer: **3 Stufen** (die Stufe wählst du je Person nach der Einsatz-Liste des Läufers).
  Je Abschnitt = ein Einsatz: ≤ 120 min → Grundsatz, > 120 min → Maximalsatz der Stufe,
  **ohne** doppelten Grundsatz. Standard: Stufe 1 = 6/7 €, Stufe 2 = 8/9 €, Stufe 3 = 10/11 €.
- **Sachbearbeiter Meldeverfahren:** genau eine Person je Wettkampf (Auswahl unter „Personen",
  Dropdown mit den USV-TU-Dresden-Leuten). Bekommt **zusätzlich** zur eigentlichen Rolle
  12 € je Abschnitt des Wettkampfs (Satz editierbar).
- Betrag je Person = Summe über alle real besetzten Abschnitte. Rolle darf je Abschnitt wechseln.
- „Tage" = Anzahl verschiedener Abschnitts-Datumswerte im Einsatz. Max. 2 Abschnitte/Tag.
- Anspruch: Meldestatus „Bestätigt" **und** „im Einsatz". Abgemeldete/No-Shows raus.
  Praktikanten/Sonderfälle über „kein Anspruch" pro Person ausschließen.

Standard-Sätze siehe `js/rates.js` (`defaultSaetze`). Dauerhaft ändern → dort anpassen und neu deployen.
Einmalige Änderung für einen Wettkampf → in der App unter „Veranstaltung".

## Selbsttest

`tests.html` im Browser öffnen (App muss über http/https laufen, nicht als `file://`).
Prüft Rechenkern und CSV-Parser gegen die Dateien in `beispiel/`.

## Lokal ausprobieren

Ein Doppelklick auf `index.html` funktioniert **nicht** (ES-Module brauchen einen
Webserver). Unter Windows ohne Zusatzinstallation:

**Doppelklick auf `Start.bat`** → ein schwarzes Fenster öffnet sich, der Browser
geht automatisch auf `http://localhost:8777/`. Das Fenster offen lassen, solange du
die App nutzt; zum Beenden schließen.

Falls Windows beim ersten Mal warnt („Ausführung von Skripts …" oder SmartScreen):
über *Weitere Informationen → Trotzdem ausführen* bzw. *Zulassen* bestätigen.

Alternativ von Hand in PowerShell (im Projektordner):

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\serve.ps1
```

`Start.bat` / `serve.ps1` sind nur für lokales Testen – für den echten Betrieb
GitHub Pages verwenden. Mit vorhandenem Node/Python geht auch `npx serve .` bzw.
`python -m http.server 8000`.

## Deploy auf GitHub Pages

1. GitHub-Konto → neues, leeres Repository `kr-abrechnung`.
2. In diesem Ordner:
   ```bash
   git remote add origin https://github.com/<DEIN-NAME>/kr-abrechnung.git
   git push -u origin main
   ```
3. Repo → **Settings → Pages** → Source „Deploy from a branch", Branch `master` (oder `main`,
   je nachdem wie er heißt), Ordner `/ (root)` → Save.
4. Nach ~1 Minute erreichbar unter `https://<DEIN-NAME>.github.io/kr-abrechnung/`.
   Auf dem Tablet als Lesezeichen / „Zum Startbildschirm hinzufügen".

Nach einer Änderung: `git commit` + `git push` – Pages aktualisiert sich automatisch.
Wenn eine neue Version nicht erscheint: Service-Worker-Cache-Version in `sw.js` hochzählen
(`kr-abrechnung-v2` → `-v3` …).

App-Icons neu erzeugen (aus `assets/logo_usv_src.png`):
`powershell -NoProfile -ExecutionPolicy Bypass -File .\make-icons.ps1`

## Ordner

```
index.html            App-Shell
css/style.css          Tablet-first Styling in USV-Optik
js/                    Anwendungscode (ES-Module)
  rates.js             Rollen + Default-Sätze + Kernregel betragJeAbschnitt()
  calc.js              Beträge, Tage, Validierung
  state.js             Projektmodell, Autosave, Datei-I/O, Import-Anwendung
  speicher.js          Speichername je Instanz (Haupt-/Test-App getrennt, Regel auch in sw.js)
  import-csv.js         Parser Meldeliste
  import-meldeergebnis.js  Parser Meldeergebnis-PDF (pdf.js)
  pdf-export.js         Auszahlungsliste-PDF (pdf-lib)
  signature.js          Unterschrift-Canvas
  views/               Ansichten + personen-tabelle.js (Prüf-/Vorschau-Tabelle, geteilt)
lib/                   pdf.js, pdf-lib (fest versioniert)
assets/                App-Icons (icon-192/512, apple-touch-icon) + logo_usv_src.png (Quelle)
assets/fonts/          Roboto / Roboto Slab als woff2 (selbst gehostet, offline)
beispiel/              Referenz-/Testdateien
make-icons.ps1         erzeugt die Icons aus assets/logo_usv_src.png
```
