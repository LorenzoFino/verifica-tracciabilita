// Rifà la verifica di una prova scaricata dalla pagina, dal terminale e senza
// passare dal server del locale. Legge il contratto da un nodo pubblico (o da
// quello indicato con --nodo).
//   node strumenti/verifica-prova.mjs prova.json [--nodo https://...]
import { readFileSync } from 'node:fs'
import { collegaContratto } from '../src/catena.js'
import { CONTRATTO, RETE } from '../src/config.js'
import { controllaEvento } from '../src/controlli.js'
import { hashFoglia } from '../src/merkle.js'

const [file, ...resto] = process.argv.slice(2)
if (!file) {
  console.error('Uso: node strumenti/verifica-prova.mjs prova.json [--nodo https://...]')
  process.exit(2)
}
const posizioneNodo = resto.indexOf('--nodo')
const nodi = posizioneNodo >= 0 ? [resto[posizioneNodo + 1]] : []

const prova = JSON.parse(readFileSync(file, 'utf8'))
if (prova.contratto.toLowerCase() !== CONTRATTO.toLowerCase() || prova.rete.chainId !== RETE.id) {
  console.warn(`Attenzione: la prova indica il contratto ${prova.contratto} sulla rete ${prova.rete.chainId}.`)
  console.warn(`Qui si controlla il contratto noto ${CONTRATTO} su ${RETE.name}.`)
}

const catena = collegaContratto(nodi)
const firmatario = await catena.firmatario(prova.idLocale)
const contesto = { idLocale: prova.idLocale, firmatario, catena, ricevute: new Map() }
console.log(`Locale ${prova.idLocale}, firmatario attuale secondo il contratto: ${firmatario}\n`)

let tuttoBene = true
for (const evento of prova.eventi) {
  const esito = await controllaEvento({ ...evento, pubblicazione: { transazione: evento.transazione } }, contesto)
  console.log(`Evento ${esito.dati?.id ?? '?'} (${esito.dati?.tipo ?? 'contenuto non leggibile'})`)
  console.log(`  impronta della foglia   ${hashFoglia(evento.contenuto)}`)
  console.log(`  firma del locale        ${esito.firma ? 'ok' : `NO (firmato da ${esito.firmatoDa ?? 'firma non leggibile'})`}`)
  console.log(`  radice dalla prova      ${esito.radice ?? 'NO: prova non coerente'}`)
  console.log(`  radice nel contratto    ${esito.blockchain ? `ok, pubblicata il ${new Date(esito.pubblicataIl * 1000).toISOString()}` : 'NO'}\n`)
  tuttoBene &&= esito.firma && esito.blockchain
}
console.log(tuttoBene ? 'Esito: tutti gli eventi sono verificati.' : 'Esito: verifica NON riuscita.')
process.exit(tuttoBene ? 0 : 1)
