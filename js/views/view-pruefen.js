import { el } from '../dom.js';
import * as store from '../state.js';
import {
  sortPersonen, gesamtSumme, fmtEuro, warnungen, personName, bargeldbedarf, stueckLabel,
} from '../calc.js';
import { personenPruefTabelle } from './personen-tabelle.js';

export function viewPruefen(host) {
  const p = store.getProject();

  const warns = warnungen(p);
  host.append(el('div', { class: 'panel stack' },
    el('h2', {}, 'Prüfen'),
    warns.length
      ? el('div', {}, ...warns.map(w => el('div', { class: 'msg ' + (w.level === 'err' ? 'err' : 'warn') }, w.text)))
      : el('div', { class: 'msg ok' }, 'Keine Auffälligkeiten.'),
  ));

  host.append(el('div', { class: 'panel' },
    personenPruefTabelle(p, sortPersonen(p.personen)),
    el('div', { class: 'row', style: 'justify-content:flex-end;margin-top:.8rem' },
      el('div', { class: 'summe' }, 'Gesamtsumme: ' + fmtEuro(gesamtSumme(p)))),
  ));

  host.append(bargeldPanel(p));
}

// Welche Scheine und Münzen werden für die Auszahlung gebraucht?
function bargeldPanel(p) {
  const bedarf = bargeldbedarf(p);
  const anzahlPersonen = bedarf.personen.length;

  const panel = el('div', { class: 'panel stack' },
    el('h3', {}, 'Bargeldbedarf'),
    bedarf.unvollstaendig
      ? el('div', { class: 'msg warn' },
          'Es fehlen noch Rollen oder Abschnittszeiten. Der Bargeldbedarf kann noch steigen.')
      : null,
  );

  if (!anzahlPersonen) {
    panel.append(el('p', { class: 'hint' }, 'Noch keine Beträge zum Auszahlen.'));
    return panel;
  }

  panel.append(
    el('p', { class: 'hint' },
      `${anzahlPersonen} Person(en) · jede Person passend, mit höchstens 50-€-Scheinen.`),
    el('div', { class: 'tablewrap' }, el('table', {},
      el('thead', {}, el('tr', {},
        el('th', {}, 'Schein / Münze'), el('th', { class: 'num' }, 'Anzahl'), el('th', { class: 'num' }, 'Wert'))),
      el('tbody', {},
        ...bedarf.gesamt.map(s => el('tr', {},
          el('td', {}, stueckLabel(s.cent)),
          el('td', { class: 'num' }, String(s.anzahl)),
          el('td', { class: 'num' }, fmtEuro(s.cent * s.anzahl / 100)))),
        el('tr', {},
          el('td', {}, el('strong', {}, 'Summe')),
          el('td', {}),
          el('td', { class: 'num' }, el('strong', {}, fmtEuro(bedarf.summe))))),
    )),
    el('details', {},
      el('summary', {}, 'Stückelung je Person anzeigen'),
      el('div', { class: 'tablewrap' }, el('table', {},
        el('thead', {}, el('tr', {},
          el('th', {}, 'Name'), el('th', { class: 'num' }, 'Betrag'), el('th', {}, 'Stückelung'))),
        el('tbody', {}, ...bedarf.personen.map(({ person, betrag, stuecke }) => el('tr', {},
          el('td', {}, personName(person)),
          el('td', { class: 'num' }, fmtEuro(betrag)),
          el('td', {}, stuecke.map(s => `${s.anzahl} × ${stueckLabel(s.cent)}`).join(', '))))),
      )),
    ),
  );
  return panel;
}
