// Dichiarazioni del menu (R13, R15), per esempio "Pesce solo fresco". Il
// gestionale le ricava dai lotti e le scrive nell'evento firmato del servizio.
// La pagina non si fida: riprende i lotti di tutto il servizio, già verificati
// uno per uno, e rifà lo stesso ragionamento.

/**
 * Il valore richiesto deve comparire come parola intera nel dato del lotto:
 * "Italia, Marche" va bene per "italia". Stessa regola di dato_corrisponde() in SQL.
 * @param {string|null|undefined} dato
 * @param {string} valore - minuscolo
 * @returns {boolean}
 */
export function corrisponde(dato, valore) {
  return String(dato ?? '').toLowerCase().split(/[^\p{L}]+/u).includes(valore)
}

/** Lotti di una dichiarazione: quelli della sua categoria più quelli che lei stessa elenca. */
function lottiInteressati(dichiarazione, lotti) {
  const elencati = new Set((dichiarazione.lotti ?? []).map(String))
  return lotti.filter(l => elencati.has(String(l.lotto)) || l.categoria === dichiarazione.categoria)
}

/**
 * Rifà il ragionamento su ogni dichiarazione dell'evento del servizio.
 * @param {object|undefined} pubblico - parte pubblica dell'evento del servizio
 * @param {object[]} lotti - parti pubbliche dei lotti del servizio che hanno superato i tre controlli
 * @returns {{codice: string, testo: string, esito: 'confermata'|'smentita'|'incompleta',
 *            lotti: number, contrari: string[]}[]}
 *   incompleta: almeno un lotto del servizio non è arrivato o non è verificato
 */
export function controllaDichiarazioni(pubblico, lotti) {
  const piatti = pubblico?.piatti ?? []
  const attesi = piatti.flatMap(p => p.lotti.map(String))
  const arrivati = new Set(lotti.map(l => String(l.lotto)))
  const completo = attesi.every(id => arrivati.has(id))
  return (pubblico?.dichiarazioni ?? []).map(d => {
    const interessati = lottiInteressati(d, lotti)
    const contrari = interessati.filter(l => !corrisponde(l[d.campo], d.valore))
      .map(l => `${l.prodotto}: ${l[d.campo] ?? 'dato mancante'}`)
    const senzaLotti = (d.piatti ?? []).some(id => !piatti.find(p => p.piatto_id === id)?.lotti.length)
    let esito = 'confermata'
    if (contrari.length > 0 || senzaLotti) esito = 'smentita'
    else if (!completo || interessati.length === 0) esito = 'incompleta'
    return { codice: d.codice, testo: d.testo, esito, lotti: interessati.length, contrari }
  })
}
