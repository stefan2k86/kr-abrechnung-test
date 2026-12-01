// Zentraler Zustand: Projektmodell, Mutationen, Autosave, Import-Anwendung, Datei-I/O.
import { defaultSaetze } from './rates.js';
import { KENNUNG } from './speicher.js';

export const SCHEMA_VERSION = 1;
const LS_KEY = `${KENNUNG}:autosave:v1`;

let project = null;
const listeners = new Set();
let dirty = false;

// ---- Modell -------------------------------------------------------------
export function leeresProjekt() {
  return {
    schemaVersion: SCHEMA_VERSION,
    erstellt: new Date().toISOString(),
    veranstaltung: {
      name: '', ausrichter: '', ort: '',
      datumVon: '', datumBis: '',
    },
    abschnitte: [],           // {id,nr,datum,wochentag,beginn,ende,quelle}
    saetze: defaultSaetze(),
    personen: [],             // s. addPersonFromCsv / addPersonManuell
    sachbearbeiterPersonId: null, // Sachbearbeiter Meldeverfahren (+12 €/Abschnitt), 1 Person/Wettkampf
    pruefer: { name: '', unterschrift: null }, // verantwortliche Person: zeichnet die Liste vor dem PDF-Export gegen
    notizen: '',
  };
}

let idCounter = 1;
export const uid = (p) => `${p}${Date.now().toString(36)}${(idCounter++).toString(36)}`;

// ---- Store ------------------------------------------------------------
export function getProject() { return project; }
export function isDirty() { return dirty; }
export function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }

function emit(meta = {}) { for (const fn of listeners) fn(project, meta); }

// Strukturelle Änderung -> volle Neudarstellung.
export function update(mutator) {
  mutator(project);
  dirty = true;
  autosave();
  emit({ quiet: false });
}

// Reine Feldbearbeitung (Text-/Zahlen-/Zeit-Eingaben) -> KEINE Neudarstellung,
// damit der Eingabefokus erhalten bleibt.
export function patch(mutator) {
  mutator(project);
  dirty = true;
  autosave();
  emit({ quiet: true });
}

export function setProject(p, { markClean = true } = {}) {
  project = migrate(p);
  dirty = !markClean;
  autosave();
  emit();
}

export function neuesProjekt() { setProject(leeresProjekt(), { markClean: false }); }

// ---- Autosave (localStorage) ---------------------------------------
let saveTimer = null;
function autosave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { localStorage.setItem(LS_KEY, JSON.stringify(project)); } catch (_) {}
  }, 400);
}
export function ladeAutosave() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    return raw ? migrate(JSON.parse(raw)) : null;
  } catch (_) { return null; }
}
export function verwerfeAutosave() { try { localStorage.removeItem(LS_KEY); } catch (_) {} }
export function markiereGespeichert() { dirty = false; emit(); }

// ---- Migration ----------------------------------------------------
function migrate(p) {
  if (!p || typeof p !== 'object') return leeresProjekt();
  p.schemaVersion = SCHEMA_VERSION;
  p.veranstaltung = { ...leeresProjekt().veranstaltung, ...(p.veranstaltung || {}) };
  delete p.veranstaltung.schiedsrichter; // Fußzeile: nur noch "USV TU Dresden e.V." + Datum
  p.pruefer = { name: '', unterschrift: null, ...(p.pruefer || {}) };
  p.saetze = { ...defaultSaetze(), ...(p.saetze || {}) };
  delete p.saetze.laeuferProAbschnitt; // abgelöst durch die 3 Läufer-Stufen
  delete p.saetze.sachbearbeiter;      // ist jetzt Zusatzfunktion, keine Rolle mehr
  p.abschnitte = Array.isArray(p.abschnitte) ? p.abschnitte : [];
  p.personen = Array.isArray(p.personen) ? p.personen : [];
  for (const pe of p.personen) {
    pe.einsaetze = Array.isArray(pe.einsaetze) ? pe.einsaetze : [];
    for (const e of pe.einsaetze) {
      if (e.rolleKey === 'laeufer') e.rolleKey = 'laeufer_1';   // alte Einzel-Rolle
      if (e.rolleKey === 'sachbearbeiter') e.rolleKey = null;    // ist keine Abschnitts-Rolle mehr
    }
  }
  if (!p.personen.some(pe => pe.id === p.sachbearbeiterPersonId)) p.sachbearbeiterPersonId = null;
  return p;
}

// ---- Datei-Export / -Import -------------------------------------
export function projektDateiname() {
  const n = (project.veranstaltung.name || 'abrechnung')
    .replace(/[^\p{L}\p{N}]+/gu, '_').replace(/^_+|_+$/g, '').slice(0, 60) || 'abrechnung';
  const d = new Date().toISOString().slice(0, 10);
  return `${d}_${n}.krabr.json`;
}

export function exportProjektBlob() {
  return new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' });
}

export async function importProjektDatei(file) {
  const text = await file.text();
  const data = JSON.parse(text);
  if (!data || typeof data !== 'object' || !('personen' in data))
    throw new Error('Das ist keine gültige Projektdatei.');
  setProject(data, { markClean: true });
}

// ---- Abschnitte ------------------------------------------------
function ensureAbschnitt(p, nr) {
  let a = p.abschnitte.find(x => x.nr === nr);
  if (!a) {
    a = { id: uid('a'), nr, datum: '', wochentag: '', beginn: '', ende: '', quelle: 'auto' };
    p.abschnitte.push(a);
    p.abschnitte.sort((x, y) => x.nr - y.nr);
  }
  return a;
}

export function abschnittHinzufuegen() {
  update(p => {
    const nr = (p.abschnitte.reduce((m, a) => Math.max(m, a.nr), 0)) + 1;
    p.abschnitte.push({ id: uid('a'), nr, datum: '', wochentag: '', beginn: '', ende: '', quelle: 'manuell' });
  });
}

export function abschnittLoeschen(id) {
  update(p => {
    p.abschnitte = p.abschnitte.filter(a => a.id !== id);
    for (const pe of p.personen) pe.einsaetze = pe.einsaetze.filter(e => e.abschnittId !== id);
  });
}

// ---- Import: Meldeliste (CSV) --------------------------------
// Baut aus einer eingelesenen Zeile die Person im Projekt (ohne den Zustand zu ändern).
export function personAusImport(src, abschnittIdFuer) {
  return {
    id: uid('p'),
    quelle: 'csv',
    nachname: src.nachname, vorname: src.vorname, zusatz: src.zusatz || '',
    verein: src.verein || '', status: src.status || '',
    platzhalter: !!src.platzhalter, nameOffen: !!src.platzhalter,
    keinAnspruch: false, ausgezahlt: false, unterschrift: null,
    einsaetze: src.abschnittNummern.map(nr => ({
      abschnittId: abschnittIdFuer(nr),
      rolleKey: src.rollen?.[nr] || null,
      imEinsatz: src.status === 'Bestätigt',
    })),
  };
}

// parsed = { veranstaltung?, abschnitte:[{nr}], personen:[{nachname,vorname,zusatz,verein,status,platzhalter,
//            abschnittNummern:[...], rollen:{nr: rolleKey}}] }
export function applyMeldeliste(parsed) {
  update(p => {
    if (parsed.veranstaltung) {
      for (const k of ['name', 'ort', 'datumVon', 'datumBis'])
        if (parsed.veranstaltung[k] && !p.veranstaltung[k]) p.veranstaltung[k] = parsed.veranstaltung[k];
    }
    const nummern = new Set(parsed.personen.flatMap(x => x.abschnittNummern));
    for (const nr of [...nummern].sort((a, b) => a - b)) ensureAbschnitt(p, nr);

    // vorhandene CSV-Personen entfernen, manuelle behalten
    p.personen = p.personen.filter(pe => pe.quelle !== 'csv');

    for (const src of parsed.personen)
      p.personen.push(personAusImport(src, (nr) => ensureAbschnitt(p, nr).id));
    if (!p.personen.some(pe => pe.id === p.sachbearbeiterPersonId)) p.sachbearbeiterPersonId = null;
  });
}

// ---- Import: Meldeergebnis (PDF) --------------------------
// parsed = { veranstaltung?, abschnitte:[{nr,datum,wochentag,beginn,ende}] }
export function applyMeldeergebnis(parsed) {
  update(p => {
    if (parsed.veranstaltung) {
      for (const k of ['name', 'ort', 'ausrichter', 'datumVon', 'datumBis'])
        if (parsed.veranstaltung[k] && !p.veranstaltung[k]) p.veranstaltung[k] = parsed.veranstaltung[k];
    }
    for (const src of parsed.abschnitte) {
      const a = ensureAbschnitt(p, src.nr);
      if (src.datum) a.datum = src.datum;
      if (src.wochentag) a.wochentag = src.wochentag;
      if (src.beginn) a.beginn = src.beginn;
      if (src.ende) a.ende = src.ende;
      a.quelle = 'pdf';
    }
    if (parsed.abschnitte.length) {
      const ds = parsed.abschnitte.map(a => a.datum).filter(Boolean).sort();
      if (ds.length && !p.veranstaltung.datumVon) p.veranstaltung.datumVon = ds[0];
      if (ds.length && !p.veranstaltung.datumBis) p.veranstaltung.datumBis = ds[ds.length - 1];
    }
  });
}

// ---- Personen manuell ------------------------------------
export function personManuellHinzufuegen({ nachname, vorname, zusatz, verein }) {
  update(p => {
    p.personen.push({
      id: uid('p'), quelle: 'manuell',
      nachname: nachname || '', vorname: vorname || '', zusatz: zusatz || '', verein: verein || '',
      status: '', keinAnspruch: false, ausgezahlt: false, unterschrift: null,
      einsaetze: [],
    });
  });
}

export function personLoeschen(id) {
  update(p => {
    p.personen = p.personen.filter(x => x.id !== id);
    if (p.sachbearbeiterPersonId === id) p.sachbearbeiterPersonId = null;
  });
}

// Platzhalter aus der Liste mit dem echten Namen versehen.
export function benennePerson(person, { nachname, vorname, verein }) {
  person.nachname = (nachname || '').trim();
  person.vorname = (vorname || '').trim();
  person.verein = (verein || '').trim();
  person.nameOffen = false;
}
export function platzhalterBenennen(id, felder) {
  update(p => {
    const pe = p.personen.find(x => x.id === id);
    if (pe) benennePerson(pe, felder);
  });
}

// Sachbearbeiter Meldeverfahren festlegen (Person-Id oder null)
export function setSachbearbeiter(personId) {
  update(p => { p.sachbearbeiterPersonId = personId || null; });
}

// Einsatz einer Person in einem Abschnitt hinzufügen / entfernen
export function einsatzToggle(personId, abschnittId, an) {
  update(p => {
    const pe = p.personen.find(x => x.id === personId); if (!pe) return;
    const idx = pe.einsaetze.findIndex(e => e.abschnittId === abschnittId);
    if (an && idx < 0) pe.einsaetze.push({ abschnittId, rolleKey: null, imEinsatz: true });
    else if (!an && idx >= 0) pe.einsaetze.splice(idx, 1);
  });
}
