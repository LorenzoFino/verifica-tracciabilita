// Disegno della pagina. La legge un cliente al tavolo, quindi il testo non usa
// termini tecnici: quelli stanno solo nel riquadro chiuso in fondo, per chi vuole
// rifare il controllo. Tutto il testo che arriva dal server passa da
// textContent (funzione el), mai da innerHTML: un contenuto pubblicato con
// dentro del codice HTML resta testo e non viene eseguito.
import { CONTRATTO, ESPLORATORE_TRANSAZIONI, RETE } from './config.js'

const FORMATO_GIORNO = new Intl.DateTimeFormat('it-IT', { timeZone: 'Europe/Rome', weekday: 'long', day: 'numeric', month: 'long' })
const FORMATO_ORA = new Intl.DateTimeFormat('it-IT', { timeZone: 'Europe/Rome', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })
const TURNI = { pranzo: 'Pranzo', cena: 'Cena' }
const METODI = { pescato: 'Pescato', allevato: 'Allevato' }
const STATI = { fresco: 'Fresco', decongelato: 'Decongelato', congelato: 'Congelato', surgelato: 'Surgelato' }

/** Crea un elemento con attributi e figli (stringhe come testo). */
function el(tag, attributi = {}, ...figli) {
  const nodo = document.createElement(tag)
  for (const [nome, valore] of Object.entries(attributi)) nodo.setAttribute(nome, valore)
  for (const figlio of figli.flat()) {
    if (figlio == null || figlio === false) continue
    nodo.append(typeof figlio === 'string' ? document.createTextNode(figlio) : figlio)
  }
  return nodo
}

const quando = (iso) => FORMATO_ORA.format(new Date(iso))
const breve = (hex) => `${hex.slice(0, 10)}…${hex.slice(-6)}`

/** Sostituisce il contenuto della pagina (le sezioni condizionali false si saltano). */
function mostra(...sezioni) {
  document.getElementById('app').replaceChildren(...sezioni.filter(Boolean))
}

function intestazione(titolo, servizio) {
  const giorno = FORMATO_GIORNO.format(new Date(`${servizio.data}T12:00:00Z`))
  return el('header', { class: 'testata' },
    el('p', { class: 'occhiello' }, 'Da dove viene'),
    el('h1', {}, titolo ?? 'Questo piatto'),
    el('p', { class: 'sottotitolo' }, `${TURNI[servizio.turno] ?? servizio.turno} di ${giorno}`))
}

/** Pagina mentre si controlla. */
export function mostraAttesa() {
  mostra(el('section', { class: 'esito esito-attesa', role: 'status' },
    el('p', { class: 'esito-titolo' }, 'Controllo in corso…'),
    el('p', {}, 'Confronto le informazioni del piatto con quelle registrate dal locale.')))
}

/**
 * Pagina di errore (rete, indirizzo sbagliato). Non è un esito negativo:
 * la verifica non si è potuta fare, e la pagina lo dice senza allarmare.
 */
export function mostraErrore(messaggio, onRiprova) {
  const bottone = el('button', { type: 'button', class: 'bottone' }, 'Riprova')
  bottone.addEventListener('click', onRiprova)
  mostra(el('section', { class: 'esito esito-neutro', role: 'alert' },
    el('p', { class: 'esito-titolo' }, 'Verifica non disponibile'), el('p', {}, messaggio), bottone))
}

/** Nessun lotto per il piatto, oppure lotti confermati ma non ancora pubblicati. */
export function mostraSenzaLotti(stato, servizio) {
  const testi = {
    nessun_lotto: ['Provenienza non indicata', 'Per questo piatto il locale non ha indicato da dove vengono gli ingredienti in questo servizio.'],
    in_attesa: ['Dati in arrivo', 'Il locale ha inserito le informazioni, ma non sono ancora state registrate. Riprova tra qualche minuto.'],
  }
  const [titolo, testo] = testi[stato] ?? ['Dati non disponibili', 'Il locale non ha risposto. Riprova tra qualche minuto.']
  mostra(intestazione(null, servizio),
    el('section', { class: 'esito esito-neutro', role: 'status' }, el('p', { class: 'esito-titolo' }, titolo), el('p', {}, testo)))
}

function rigaControllo(riuscito, testo) {
  return el('li', { class: riuscito ? 'ok' : 'ko' },
    el('span', { class: 'segno', 'aria-hidden': 'true' }, riuscito ? '✓' : '✕'),
    el('span', {}, `${riuscito ? '' : 'Non riuscito: '}${testo}`))
}

function bottoneScarica(onScarica, classe = 'bottone') {
  const bottone = el('button', { type: 'button', class: classe }, 'Scarica la prova')
  bottone.addEventListener('click', onScarica)
  return bottone
}

function elencoControlli(controlli) {
  return el('ul', { class: 'controlli' },
    rigaControllo(controlli.firma, 'firma del locale'),
    rigaControllo(controlli.prova, 'radice ricalcolata con la prova di inclusione'),
    rigaControllo(controlli.blockchain, 'radice uguale a quella sulla blockchain'))
}

/**
 * Esito negativo: niente toni da accusa, perché la pagina non sa se è un
 * guasto o una modifica. Dice cosa significa e cosa può fare il cliente.
 */
function riquadroNonVerificato(onScarica) {
  return el('section', { class: 'esito esito-ko', role: 'status' },
    el('p', { class: 'esito-titolo' }, 'I dati non corrispondono'),
    el('p', {}, 'Le informazioni di questo piatto sono diverse da quelle che il locale aveva registrato. ' +
      'Può essere un problema tecnico oppure una modifica fatta dopo.'),
    el('p', { class: 'esito-sottotitolo' }, 'Cosa puoi fare'),
    el('ul', { class: 'azioni' },
      el('li', {}, 'Chiedi al personale del locale.'),
      el('li', {}, 'Scarica la prova: puoi mostrarla a chi fa i controlli.')),
    bottoneScarica(onScarica))
}

function riquadroEsito(esito, onScarica) {
  if (esito.esito !== 'verificato') return riquadroNonVerificato(onScarica)
  const ora = quando(esito.pubblicataIl * 1000)
  return el('section', { class: 'esito esito-ok', role: 'status' },
    el('p', { class: 'esito-titolo' }, 'Dati verificati'),
    el('p', {}, `Il locale ha registrato queste informazioni il ${ora}. Da allora nessuno le ha cambiate.`))
}

/** Simbolo del congelato: riga solo se c'è qualcosa da dire al cliente. */
function rigaSimbolo({ simbolo, coerente, nonFreschi }) {
  if (simbolo === null) return null
  const elenco = nonFreschi.join(', ')
  if (coerente && simbolo) return rigaNeutra(`Nel piatto c'è un prodotto non fresco (${elenco}). È segnalato anche sul menu.`)
  if (coerente) return rigaEsito(true, 'Tutti gli ingredienti elencati qui sopra sono freschi.')
  if (!simbolo) return rigaEsito(false, `Nel piatto c'è un prodotto non fresco (${elenco}), ma sul menu non era segnalato.`)
  return rigaNeutra('Sul menu il piatto è segnalato come non fresco, ma gli ingredienti elencati risultano freschi.')
}

function rigaEsito(riuscito, testo) {
  return el('li', { class: riuscito ? 'ok' : 'ko' },
    el('span', { class: 'segno', 'aria-hidden': 'true' }, riuscito ? '✓' : '✕'), el('span', {}, testo))
}

function rigaNeutra(testo) {
  return el('li', {}, el('span', { class: 'segno', 'aria-hidden': 'true' }, '·'), el('span', {}, testo))
}

/** Una dichiarazione del menu con l'esito del ragionamento rifatto dalla pagina. */
function rigaDichiarazione({ testo, esito, contrari }) {
  if (esito === 'confermata') return rigaEsito(true, `${testo}: lo confermano gli ingredienti registrati per questo servizio.`)
  if (esito === 'smentita') {
    return rigaEsito(false, `${testo}: i prodotti usati non lo confermano${contrari.length ? ` (${contrari.join(', ')})` : ''}.`)
  }
  return rigaNeutra(`${testo}: non si riesce a controllare, manca qualche informazione.`)
}

/** Le dichiarazioni del servizio, ricontrollate sui lotti, e il simbolo del piatto (R13-R15). */
function sezioneDichiarazioni({ esito, simbolo, dichiarazioni }) {
  if (esito !== 'verificato') return null
  const righe = [...dichiarazioni.map(rigaDichiarazione), rigaSimbolo(simbolo)].filter(Boolean)
  if (righe.length === 0) return null
  return el('section', { class: 'dichiarazione' },
    el('h2', {}, 'Cosa dice il menu'),
    el('ul', { class: 'controlli' }, righe))
}

function schedaLotto({ dati, firma, prova, blockchain }) {
  const p = dati?.pubblico ?? {}
  const verificato = firma && prova && blockchain
  const voce = (etichetta, valore) => valore ? [el('dt', {}, etichetta), el('dd', {}, String(valore))] : []
  return el('article', { class: verificato ? 'lotto' : 'lotto lotto-ko' },
    !verificato && el('p', { class: 'lotto-avviso' }, '✕ Informazioni diverse da quelle registrate'),
    el('h3', {}, p.prodotto ?? 'Prodotto'),
    el('dl', {}, voce('Origine', p.origine), voce('Tipo', METODI[p.metodo_produzione]),
      voce('Stato', STATI[p.stato] ?? p.stato), voce('Certificazione', p.certificazione)),
    p.ricevuto_il && el('p', { class: 'nota' }, `Arrivato il ${quando(p.ricevuto_il)}`),
    dati?.tipo === 'correzione' && el('p', { class: 'nota nota-correzione' }, `Informazioni corrette dal locale il ${quando(dati.creato_il)}`))
}

function sezioneLotti(esito) {
  return el('section', { class: 'lotti' },
    el('h2', {}, 'Gli ingredienti'),
    esito.lotti.map(schedaLotto),
    esito.lottiMancanti > 0 && el('p', { class: 'nota' },
      'Manca qualche ingrediente: non è stato possibile controllarlo.'))
}

function dettagliTecnici(esito, onScarica) {
  const righe = esito.eventi.map(e => el('li', {},
    `${e.dati?.tipo ?? 'evento'} · foglia ${e.originale.indice + 1} di ${e.originale.numeroFoglie} · ` +
    `radice ${e.radice ? breve(e.radice) : 'non valida'} · firmato da ${e.firmatoDa ? breve(e.firmatoDa) : '?'} `,
    e.originale.pubblicazione?.transazione && el('a', {
      href: `${ESPLORATORE_TRANSAZIONI}${e.originale.pubblicazione.transazione}`, target: '_blank', rel: 'noopener',
    }, 'transazione')))
  return el('details', { class: 'tecnico' },
    el('summary', {}, 'Dettagli tecnici'),
    elencoControlli(esito.controlli),
    esito.problemi.length > 0 && el('ul', { class: 'problemi' }, esito.problemi.map(p => el('li', {}, p))),
    esito.lottiMancanti > 0 && el('p', {}, `Lotti del piatto non arrivati alla pagina: ${esito.lottiMancanti}.`),
    el('p', {}, `Contratto ${breve(CONTRATTO)} su ${RETE.name} (rete di prova). Firmatario del locale secondo il contratto: ${esito.firmatario}`),
    el('ul', {}, righe),
    el('p', {}, 'Una firma vale se è della chiave che il locale usa oggi o di quella che ha pubblicato la radice, letta dalla transazione.'),
    el('p', {}, 'Il codice di questa pagina è pubblico. Con la prova scaricata il controllo si può rifare con un altro strumento.'),
    esito.esito === 'verificato' && bottoneScarica(onScarica))
}

/** Pagina con l'esito della verifica. */
export function mostraEsito(esito, onScarica) {
  mostra(intestazione(esito.piatto, esito.servizio), riquadroEsito(esito, onScarica),
    sezioneLotti(esito), sezioneDichiarazioni(esito),
    esito.esito === 'verificato' && el('p', { class: 'avvertenza' },
      'Le informazioni le inserisce il locale. Il tuo telefono le ha confrontate con un registro pubblico, ' +
      'che il locale non può modificare. Il controllo dice che non sono state cambiate, non che siano esatte.'),
    dettagliTecnici(esito, onScarica))
}
