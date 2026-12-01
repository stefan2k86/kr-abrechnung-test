// Parser für die Kampfrichter-Listen als CSV.
// Format: Semikolon-getrennt, Encoding meist Windows-1252 / ISO-8859-1.
//   Zeile 1: Titel "Gemeldete|Geplante Kampfrichter der Veranstaltung <Name> [am <Datum>, <Ort>, ...]"
//   Kopfzeile: die Spalten werden über ihre Überschrift gefunden (Reihenfolge egal).
//     Pflicht: "Name" und "Verein" oder "Position". Optional: "Status", "Position".
//   danach je Abschnitt eine Zeile "Abschnitt N;" + Datenzeilen.
// Alte Meldeliste: "Nr.;Name;Verein;Status;Lizenz;" (Status, keine Rolle)
// Planungsliste:   "Position;Name;Verein;Lizenz;Wunsch;" (Rolle je Abschnitt, kein Status)

// Position (ohne laufende Nummer) -> Rolle der App
const ROLLE_JE_POSITION = {
  SCH: 'schiedsrichter',
  ST: 'starter',
  SPR: 'sprecher',
  PKF: 'protokoll',
  AW: 'auswerter',
  SR: 'schwimmrichter',
  ZNO: 'zeitnehmer_obmann',
  ZN: 'zeitnehmer',
  ZR: 'zielrichter',
  WR: 'wenderichter',
};

export async function parseMeldelisteFile(file) {
  const buf = await file.arrayBuffer();
  let text;
  try { text = new TextDecoder('windows-1252', { fatal: false }).decode(buf); }
  catch (_) { text = new TextDecoder('iso-8859-1').decode(buf); }
  // Falls die Datei doch UTF-8 mit BOM ist:
  if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
  return parseMeldelisteText(text);
}

export function parseMeldelisteText(text) {
  const lines = text.split(/\r\n|\r|\n/).map(l => l.trim());
  const result = { veranstaltung: null, abschnitte: [], personen: [], unbekanntePositionen: [], doppelt: [] };

  let spalten = null;          // Spaltennummern aus der Kopfzeile
  let currentAbschnitt = null;
  const byKey = new Map();     // "nachname|vorname|zusatz" -> person

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line) continue;

    const cells = line.split(';').map(c => c.trim());
    const kopf = findeSpalten(cells);
    if (kopf) { spalten = kopf; continue; }

    if (i === 0) { result.veranstaltung = parseTitel(line.replace(/[;\s]+$/, '')); continue; }

    const mAb = /^Abschnitt\s+(\d+)/i.exec(cells[0]);
    if (mAb) {
      currentAbschnitt = parseInt(mAb[1], 10);
      if (!result.abschnitte.some(a => a.nr === currentAbschnitt)) result.abschnitte.push({ nr: currentAbschnitt });
      continue;
    }

    if (!spalten || currentAbschnitt == null) continue;
    const zelle = (spalte) => (spalte >= 0 && cells[spalte]) || '';
    const nameRaw = zelle(spalten.name);
    if (!nameRaw) continue;

    const platzhalter = /platzhalter/i.test(nameRaw);
    const { nachname, vorname, zusatz } = platzhalter ? platzhalterName(nameRaw) : splitName(nameRaw);
    // Ohne Status-Spalte (Planungsliste) gilt jede eingeteilte Person als bestätigt.
    const status = spalten.status >= 0 ? normStatus(zelle(spalten.status)) : 'Bestätigt';
    const key = `${nachname}|${vorname}|${zusatz}`.toLowerCase();

    let pe = byKey.get(key);
    if (!pe) {
      pe = { nachname, vorname, zusatz, verein: zelle(spalten.verein), status, platzhalter, abschnittNummern: [], rollen: {} };
      byKey.set(key, pe);
      result.personen.push(pe);
    }
    // "Abgemeldet" gewinnt für die Anzeige des Status
    if (status === 'Abgemeldet') pe.status = 'Abgemeldet';
    if (!pe.abschnittNummern.includes(currentAbschnitt)) pe.abschnittNummern.push(currentAbschnitt);

    const position = zelle(spalten.position);
    if (!position) continue;
    const kuerzel = position.replace(/\s*\d+$/, '').toUpperCase();
    const rolle = ROLLE_JE_POSITION[kuerzel];
    if (!rolle) {
      if (!result.unbekanntePositionen.includes(kuerzel)) result.unbekanntePositionen.push(kuerzel);
    } else if (!pe.rollen[currentAbschnitt]) {
      pe.rollen[currentAbschnitt] = rolle;
    } else if (pe.rollen[currentAbschnitt] !== rolle) {
      // Je Abschnitt gibt es nur eine Rolle: die erste bleibt, der Rest wird gemeldet.
      result.doppelt.push(`${nameRaw}, Abschnitt ${currentAbschnitt}: ${position}`);
    }
  }

  if (!spalten || !result.personen.length) {
    throw new Error('Aufbau der Datei nicht erkannt: Es braucht eine Kopfzeile mit „Name“ und ' +
      '„Verein“ oder „Position“ sowie Zeilen „Abschnitt 1“. Es wurde nichts geändert.');
  }
  result.abschnitte.sort((a, b) => a.nr - b.nr);
  for (const p of result.personen) p.abschnittNummern.sort((a, b) => a - b);
  return result;
}

// Ist das die Kopfzeile? Dann die Spaltennummern liefern, sonst null.
function findeSpalten(cells) {
  const finde = (ueberschrift) => cells.findIndex(c => c.toLowerCase() === ueberschrift);
  const s = { name: finde('name'), verein: finde('verein'), status: finde('status'), position: finde('position') };
  return s.name >= 0 && (s.verein >= 0 || s.position >= 0) ? s : null;
}

// "X (Platzhalter), 03" -> "Platzhalter 03" (der echte Name wird in der App nachgetragen)
function platzhalterName(raw) {
  const nr = /(\d+)\s*$/.exec(raw)?.[1] || '';
  return { nachname: `Platzhalter ${nr}`.trim(), vorname: '', zusatz: '' };
}

// Kurztext nach dem Einlesen. `pruefen` = true, wenn etwas von Hand nachzuarbeiten ist.
export function importZusammenfassung(parsed) {
  const zeilen = [`${parsed.personen.length} Personen, ${parsed.abschnitte.length} Abschnitt(e) aus der Meldeliste übernommen.`];
  const platzhalter = parsed.personen.filter(p => p.platzhalter).length;
  if (platzhalter) zeilen.push(`${platzhalter} Platzhalter: Namen im Tab „Personen“ eintragen.`);
  if (parsed.unbekanntePositionen.length)
    zeilen.push(`Unbekannte Position(en): ${parsed.unbekanntePositionen.join(', ')} – Rolle bitte von Hand wählen.`);
  if (parsed.doppelt.length)
    zeilen.push(`Doppelt eingeteilt (nur die erste Rolle zählt): ${parsed.doppelt.join('; ')}`);
  return { text: zeilen.join('\n'), pruefen: parsed.unbekanntePositionen.length > 0 || parsed.doppelt.length > 0 };
}

function normStatus(s) {
  const t = s.toLowerCase();
  if (t.startsWith('abgemeld')) return 'Abgemeldet';
  if (t.startsWith('best')) return 'Bestätigt';
  return s || '';
}

// "Nachname, Vorname (Zusatz)"  ->  Teile
export function splitName(raw) {
  let zusatz = '';
  let s = raw.trim();
  const mZ = /\(([^)]*)\)\s*$/.exec(s);
  if (mZ) { zusatz = mZ[1].trim(); s = s.slice(0, mZ.index).trim(); }
  const komma = s.indexOf(',');
  if (komma >= 0) {
    return { nachname: s.slice(0, komma).trim(), vorname: s.slice(komma + 1).trim(), zusatz };
  }
  return { nachname: s, vorname: '', zusatz };
}

// Titel: "Gemeldete|Geplante Kampfrichter der Veranstaltung <NAME> am <DATUM>, <ORT>, <AUSRICHTER>"
function parseTitel(line) {
  const out = { name: '', ort: '', datumVon: '', datumBis: '' };
  let s = line.replace(/^(Gemeldete|Geplante) Kampfrichter der Veranstaltung\s*/i, '').trim();
  const mDatum = /\bam\s+([0-9./]+)\s*,?/i.exec(s);
  if (mDatum) {
    const range = parseDatumsBereich(mDatum[1]);
    out.datumVon = range.von; out.datumBis = range.bis;
    out.name = s.slice(0, mDatum.index).trim().replace(/,\s*$/, '');
    const rest = s.slice(mDatum.index + mDatum[0].length).split(',').map(x => x.trim()).filter(Boolean);
    if (rest.length) out.ort = rest.join(', ');
  } else {
    out.name = s;
  }
  return out;
}

// "25./26.04.2026" -> {von:"2026-04-25", bis:"2026-04-26"}; "27.06.2026" -> beide gleich
function parseDatumsBereich(str) {
  const s = str.trim();
  const mRange = /^(\d{1,2})\.(?:\/(\d{1,2})\.)?(\d{1,2})\.(\d{4})$/.exec(s);
  if (mRange) {
    const d1 = mRange[1], d2 = mRange[2] || mRange[1], mon = mRange[3], jahr = mRange[4];
    return { von: iso(jahr, mon, d1), bis: iso(jahr, mon, d2) };
  }
  const mSingle = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(s);
  if (mSingle) { const v = iso(mSingle[3], mSingle[2], mSingle[1]); return { von: v, bis: v }; }
  return { von: '', bis: '' };
}
const iso = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
