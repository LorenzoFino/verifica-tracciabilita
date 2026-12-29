// Servizio da verificare, deciso dalla pagina e non dal server: se l'indirizzo
// non dice altro è quello in corso in Italia. Stessa regola del gestionale:
// dalle 16 la cena, e fino alle 5 del mattino è ancora la cena del giorno prima.
const ORA_INIZIO_CENA = 16
const ORA_FINE_GIORNATA = 5

const FORMATO_ROMA = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', hourCycle: 'h23',
})

/** @param {string} data - "AAAA-MM-GG" @returns {string} */
function giornoPrima(data) {
  const giorno = new Date(`${data}T12:00:00Z`)
  giorno.setUTCDate(giorno.getUTCDate() - 1)
  return giorno.toISOString().slice(0, 10)
}

/**
 * @param {URLSearchParams} parametri - può contenere data=AAAA-MM-GG e turno=pranzo|cena
 * @param {Date} [adesso]
 * @returns {{data: string, turno: 'pranzo'|'cena'}}
 */
export function servizioDaVerificare(parametri, adesso = new Date()) {
  const data = parametri.get('data')
  const turno = parametri.get('turno')
  if (data && /^\d{4}-\d{2}-\d{2}$/.test(data) && (turno === 'pranzo' || turno === 'cena')) {
    return { data, turno }
  }
  const parti = Object.fromEntries(FORMATO_ROMA.formatToParts(adesso).map(p => [p.type, p.value]))
  const oggi = `${parti.year}-${parti.month}-${parti.day}`
  const ora = Number(parti.hour)
  if (ora < ORA_FINE_GIORNATA) return { data: giornoPrima(oggi), turno: 'cena' }
  return { data: oggi, turno: ora < ORA_INIZIO_CENA ? 'pranzo' : 'cena' }
}
