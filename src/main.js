// Avvio della pagina di verifica: legge piatto e locale dall'indirizzo, chiede
// gli eventi alla lettura pubblica, li controlla e mostra l'esito.
// Indirizzo: ?piatto=3[&locale=1][&data=AAAA-MM-GG&turno=pranzo|cena][&nodo=https://...]
import './stile.css'
import { CONTRATTO, ID_LOCALE_PREDEFINITO, RETE, URL_LETTURA } from './config.js'
import { collegaContratto } from './catena.js'
import { verificaPiatto } from './controlli.js'
import { servizioDaVerificare } from './servizio.js'
import { mostraAttesa, mostraErrore, mostraEsito, mostraSenzaLotti } from './vista.js'

const parametri = new URLSearchParams(location.search)
const idPiatto = Number(parametri.get('piatto'))
const idLocale = Number(parametri.get('locale') ?? ID_LOCALE_PREDEFINITO)
const servizio = servizioDaVerificare(parametri)
const nodoScelto = parametri.get('nodo')

/** Chiede gli eventi del piatto per il servizio deciso dalla pagina. */
async function leggiEventi() {
  const indirizzo = new URL(URL_LETTURA)
  indirizzo.search = new URLSearchParams({ piatto: idPiatto, ...servizio }).toString()
  const risposta = await fetch(indirizzo)
  if (!risposta.ok) throw new Error(`lettura: ${risposta.status}`)
  return risposta.json()
}

/** Salva un file JSON con tutto quello che serve per rifare il controllo altrove. */
function scaricaProva(risposta) {
  const prova = {
    formato: 'prova-tracciabilita-1',
    rete: { nome: RETE.name, chainId: RETE.id },
    contratto: CONTRATTO,
    idLocale,
    piatto: idPiatto,
    servizio,
    eventi: [...risposta.eventi, ...(risposta.altriLotti ?? [])].map(({ contenuto, firma, indice, numeroFoglie, prova: percorso, pubblicazione }) =>
      ({ contenuto, firma, indice, numeroFoglie, prova: percorso, transazione: pubblicazione?.transazione ?? null })),
    scaricataIl: new Date().toISOString(),
  }
  const file = new Blob([JSON.stringify(prova, null, 2)], { type: 'application/json' })
  const link = Object.assign(document.createElement('a'), {
    href: URL.createObjectURL(file), download: `prova-piatto-${idPiatto}-${servizio.data}-${servizio.turno}.json`,
  })
  link.click()
  URL.revokeObjectURL(link.href)
}

async function avvia() {
  if (!Number.isInteger(idPiatto) || idPiatto <= 0) {
    mostraErrore('L\'indirizzo non indica un piatto. Riapri la verifica dal menu.', avvia)
    return
  }
  mostraAttesa()
  try {
    const risposta = await leggiEventi()
    if (risposta.stato !== 'pubblicato') {
      mostraSenzaLotti(risposta.stato, servizio)
      return
    }
    const catena = collegaContratto(nodoScelto ? [nodoScelto] : [])
    const esito = await verificaPiatto(risposta, { idPiatto, idLocale, servizioChiesto: servizio, catena })
    mostraEsito(esito, () => scaricaProva(risposta))
  } catch (e) {
    console.error('Verifica non riuscita:', e)
    mostraErrore('Non riesco a fare la verifica adesso. Non vuol dire che i dati siano sbagliati: ' +
      'controlla la connessione e riprova.', avvia)
  }
}

avvia()
