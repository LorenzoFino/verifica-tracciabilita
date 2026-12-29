// I controlli della pagina di verifica (R19). Per ogni evento ricevuto:
//   1. firma: l'impronta del contenuto è firmata dall'indirizzo che il
//      contratto registra per il locale;
//   2. prova: dalla prova di inclusione si ricalcola una radice;
//   3. blockchain: quella radice è registrata nel contratto, con la sua ora.
// La firma vale se è della chiave del locale di oggi oppure di quella che ha
// pubblicato la radice (letta dalla ricevuta della transazione): così un
// cambio di chiave non fa risultare falsi gli eventi vecchi.
// In più si controlla che gli eventi siano proprio quelli del piatto e del
// servizio chiesti, così il server non può mandare eventi veri ma di un altro
// giorno o di un altro piatto. Tutti i dati mostrati al cliente si leggono dal
// contenuto verificato, mai da altri campi della risposta.
import { isAddressEqual, recoverMessageAddress } from 'viem'
import { controllaDichiarazioni } from './dichiarazioni.js'
import { hashFoglia, radiceDaProva } from './merkle.js'

/** @param {string} contenuto @returns {object|null} */
function leggiContenuto(contenuto) {
  try {
    return JSON.parse(contenuto)
  } catch {
    return null // contenuto non valido: il controllo della firma fallirà comunque
  }
}

/**
 * Indirizzo che ha firmato la foglia, null se la firma non è leggibile.
 * @param {`0x${string}`} foglia
 * @param {string} firma
 * @returns {Promise<string|null>}
 */
async function autoreFirma(foglia, firma) {
  try {
    return await recoverMessageAddress({ message: { raw: foglia }, signature: firma })
  } catch (e) {
    console.warn('Firma non leggibile:', e)
    return null
  }
}

/**
 * Chiave che ha pubblicato la radice dell'evento, se la ricevuta della
 * transazione indicata conferma proprio quella radice per quel locale.
 * La transazione arriva dal server, ma una transazione sbagliata non supera
 * questo controllo. Le ricevute si leggono una volta per transazione.
 * @returns {Promise<string|null>}
 */
async function chiaveDellaPubblicazione(evento, radice, { idLocale, catena, ricevute }) {
  const hash = evento.pubblicazione?.transazione
  if (!radice || !hash || !catena.pubblicazione) return null
  if (!ricevute.has(hash)) {
    ricevute.set(hash, catena.pubblicazione(hash).catch(e => {
      console.warn('Ricevuta non leggibile:', e)
      return null
    }))
  }
  const pubblicazione = await ricevute.get(hash)
  const confermata = pubblicazione?.radici.some(r =>
    r.idLocale === idLocale && r.radice.toLowerCase() === radice.toLowerCase())
  return confermata ? pubblicazione.mittente : null
}

/** Ora di pubblicazione della radice nel contratto, letta una volta sola per radice. */
function oraDellaRadice(radice, { idLocale, catena, radici }) {
  if (!radici) return catena.pubblicataIl(idLocale, radice)
  if (!radici.has(radice)) radici.set(radice, catena.pubblicataIl(idLocale, radice))
  return radici.get(radice)
}

/**
 * I tre controlli su un evento.
 * @param {{contenuto: string, firma: string, indice: number, numeroFoglie: number, prova: string[],
 *          pubblicazione?: {transazione?: string}}} evento
 * @param {{idLocale: number, firmatario: string, catena: object, ricevute: Map, radici?: Map}} contesto
 * @returns {Promise<{dati: object|null, firma: boolean, prova: boolean, blockchain: boolean,
 *                    radice: string|null, pubblicataIl: number, firmatoDa: string|null}>}
 */
export async function controllaEvento(evento, contesto) {
  const { firmatario } = contesto
  const foglia = hashFoglia(evento.contenuto)
  const radice = radiceDaProva(foglia, evento.indice, evento.numeroFoglie, evento.prova ?? [])
  const pubblicataIl = radice ? Number(await oraDellaRadice(radice, contesto)) : 0
  const autore = await autoreFirma(foglia, evento.firma)
  const chiaveAllora = await chiaveDellaPubblicazione(evento, radice, contesto)
  const ammesse = [firmatario, chiaveAllora].filter(Boolean)
  return {
    dati: leggiContenuto(evento.contenuto),
    firma: autore !== null && ammesse.some(chiave => isAddressEqual(autore, chiave)),
    prova: radice !== null,
    blockchain: pubblicataIl > 0,
    radice,
    pubblicataIl,
    firmatoDa: autore,
  }
}

/** L'evento dei lotti del servizio (o la sua correzione) tra quelli controllati. */
function eventoDelServizio(controllati) {
  return controllati.filter(c => c.dati?.pubblico?.servizio && Array.isArray(c.dati.pubblico.piatti))
}

/** Gli eventi dei lotti: tutto quello che non è il servizio. */
function eventiLotto(controllati) {
  const servizi = new Set(eventoDelServizio(controllati))
  return controllati.filter(c => !servizi.has(c))
}

/**
 * Coerenza tra il simbolo del congelato e i lotti (R14): con almeno un lotto
 * congelato, decongelato o surgelato il piatto deve avere il simbolo.
 * @returns {{simbolo: boolean|null, nonFreschi: string[], coerente: boolean|null}}
 *   simbolo e coerente sono null per gli eventi registrati prima del simbolo
 */
function simboloDelPiatto(piatto, lotti) {
  const nonFreschi = lotti
    .map(c => c.dati?.pubblico)
    .filter(p => p?.stato && p.stato !== 'fresco')
    .map(p => `${p.prodotto} ${p.stato}`)
  const simbolo = typeof piatto?.congelato === 'boolean' ? piatto.congelato : null
  return {
    simbolo,
    nonFreschi,
    coerente: simbolo === null ? null : simbolo === nonFreschi.length > 0,
  }
}

/**
 * Controlla che gli eventi siano del piatto e del servizio chiesti.
 * @returns {{problemi: string[], piatto: object|null, lottiAttesi: string[]}}
 */
function controllaCollegamenti(controllati, idPiatto, servizioChiesto) {
  const problemi = []
  const servizi = eventoDelServizio(controllati)
  if (servizi.length !== 1) {
    return { problemi: ['Manca l\'elenco dei lotti del servizio, o ce n\'è più di uno.'], piatto: null, lottiAttesi: [] }
  }
  const { servizio, piatti } = servizi[0].dati.pubblico
  if (servizio.data !== servizioChiesto.data || servizio.turno !== servizioChiesto.turno) {
    problemi.push('I lotti ricevuti sono di un servizio diverso da quello chiesto.')
  }
  const piatto = piatti.find(p => p.piatto_id === idPiatto) ?? null
  if (!piatto) problemi.push('Il piatto non compare nei lotti pubblicati per il servizio.')
  const lottiAttesi = (piatto?.lotti ?? []).map(String)
  const lottiRicevuti = eventiLotto(controllati).map(c => String(c.dati?.pubblico?.lotto))
  for (const lotto of lottiRicevuti) {
    if (!lottiAttesi.includes(lotto)) problemi.push('È arrivato un lotto che non appartiene a questo piatto.')
  }
  if (new Set(lottiRicevuti).size !== lottiRicevuti.length) problemi.push('Lo stesso lotto è arrivato due volte.')
  return { problemi, piatto, lottiAttesi }
}

/**
 * I lotti degli altri piatti servono solo a ricontrollare le dichiarazioni:
 * devono essere eventi di lotti usati nello stesso servizio.
 * @returns {string[]} problemi trovati
 */
function controllaAltriLotti(altri, servizio) {
  const delServizio = new Set((servizio?.dati.pubblico.piatti ?? []).flatMap(p => p.lotti.map(String)))
  const estranei = altri.some(c => !delServizio.has(String(c.dati?.pubblico?.lotto)))
  return estranei ? ['È arrivato un lotto che non appartiene a questo servizio.'] : []
}

/** Lotti che hanno superato i tre controlli: solo su questi si ricontrollano le dichiarazioni. */
function lottiVerificati(lotti) {
  return lotti.filter(c => c.firma && c.prova && c.blockchain).map(c => c.dati?.pubblico).filter(Boolean)
}

/**
 * Verifica la risposta della lettura pubblica per un piatto.
 * @param {object} risposta - corpo restituito da verifica-piatto
 * @param {{idPiatto: number, idLocale: number, servizioChiesto: {data: string, turno: string},
 *          catena: object}} opzioni - il servizio lo decide la pagina, non il server
 * @returns {Promise<object>} esito da mostrare
 */
export async function verificaPiatto(risposta, { idPiatto, idLocale, servizioChiesto, catena }) {
  if (risposta.stato !== 'pubblicato') return { esito: risposta.stato }
  const firmatario = await catena.firmatario(idLocale)
  const contesto = { idLocale, firmatario, catena, ricevute: new Map(), radici: new Map() }
  const controlla = (eventi) => Promise.all(eventi.map(e => controllaEvento(e, contesto)))
  const originaliAltri = risposta.altriLotti ?? []
  const [delPiatto, altri] = await Promise.all([controlla(risposta.eventi), controlla(originaliAltri)])
  const controllati = [...delPiatto, ...altri]
  const { problemi, piatto, lottiAttesi } = controllaCollegamenti(delPiatto, idPiatto, servizioChiesto)

  const tutti = (chiave) => controllati.every(c => c[chiave])
  const controlli = { firma: tutti('firma'), prova: tutti('prova'), blockchain: tutti('blockchain') }
  const servizio = eventoDelServizio(delPiatto)[0]
  const lotti = eventiLotto(delPiatto)
  problemi.push(...controllaAltriLotti(altri, servizio))
  const lottiPresenti = new Set(lotti.map(c => String(c.dati?.pubblico?.lotto)))
  return {
    esito: controlli.firma && controlli.prova && controlli.blockchain && problemi.length === 0
      ? 'verificato' : 'non_verificato',
    controlli,
    problemi,
    firmatario,
    piatto: piatto?.piatto ?? null,
    servizio: servizio?.dati.pubblico.servizio ?? servizioChiesto,
    lotti,
    lottiMancanti: lottiAttesi.filter(id => !lottiPresenti.has(id)).length,
    simbolo: simboloDelPiatto(piatto, lotti),
    dichiarazioni: controllaDichiarazioni(servizio?.dati.pubblico, lottiVerificati([...lotti, ...altri])),
    pubblicataIl: Math.max(0, ...delPiatto.map(c => c.pubblicataIl)),
    eventi: controllati.map((c, i) => ({ ...c, originale: [...risposta.eventi, ...originaliAltri][i] })),
  }
}
