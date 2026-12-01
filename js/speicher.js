// Haupt- und Test-App liegen unter derselben Web-Adresse und teilen sich damit den
// Browser-Speicher. Der Pfad entscheidet, unter welchem Namen gespeichert wird.
// Die Haupt-App behält ihren bisherigen Namen, damit vorhandene Daten erhalten bleiben.
// Dieselbe Regel steht in sw.js (der Service Worker kann dieses Modul nicht laden).
export function appKennung(pfad) {
  return /\/kr-abrechnung-test(\/|$)/.test(pfad || '') ? 'kr-abrechnung-test' : 'kr-abrechnung';
}

export const KENNUNG = appKennung(globalThis.location?.pathname);
