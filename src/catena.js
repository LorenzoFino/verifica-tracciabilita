// Letture dal contratto RegistroRadici attraverso nodi pubblici di Polygon.
// Sono le uniche informazioni di cui la pagina si fida: chi firma per il
// locale, quando una radice è stata pubblicata e da chi.
import { createPublicClient, fallback, http, isAddressEqual, parseEventLogs } from 'viem'
import { CONTRATTO, NODI_PUBBLICI, RETE } from './config.js'

const ABI = [
  {
    type: 'function', name: 'firmatario', stateMutability: 'view',
    inputs: [{ name: 'idLocale', type: 'uint256' }], outputs: [{ type: 'address' }],
  },
  {
    type: 'function', name: 'pubblicataIl', stateMutability: 'view',
    inputs: [{ name: 'idLocale', type: 'uint256' }, { name: 'radice', type: 'bytes32' }],
    outputs: [{ type: 'uint256' }],
  },
  {
    type: 'event', name: 'RadicePubblicata',
    inputs: [
      { name: 'idLocale', type: 'uint256', indexed: true },
      { name: 'radice', type: 'bytes32', indexed: true },
      { name: 'quando', type: 'uint256', indexed: false },
      { name: 'numeroEventi', type: 'uint32', indexed: false },
    ],
  },
]

/**
 * Chi ha pubblicato e quali radici, letto dalla ricevuta di una transazione.
 * Il contratto accetta una radice solo dal firmatario del locale in quel
 * momento, quindi il mittente è la chiave valida alla pubblicazione, anche se
 * oggi il locale ne usa un'altra.
 * @returns {Promise<{mittente: string, radici: {idLocale: number, radice: string}[]}|null>}
 */
async function leggiPubblicazione(nodo, hashTransazione) {
  const ricevuta = await nodo.getTransactionReceipt({ hash: hashTransazione })
  if (ricevuta.status !== 'success' || !ricevuta.to || !isAddressEqual(ricevuta.to, CONTRATTO)) return null
  const registri = ricevuta.logs.filter(l => isAddressEqual(l.address, CONTRATTO))
  const eventi = parseEventLogs({ abi: ABI, eventName: 'RadicePubblicata', logs: registri })
  return {
    mittente: ricevuta.from,
    radici: eventi.map(e => ({ idLocale: Number(e.args.idLocale), radice: e.args.radice })),
  }
}

/**
 * Collegamento in sola lettura al contratto.
 * @param {string[]} [nodiAggiuntivi] - nodi scelti da chi verifica, provati per primi
 * @returns {{firmatario: (idLocale: number) => Promise<string>,
 *            pubblicataIl: (idLocale: number, radice: string) => Promise<bigint>,
 *            pubblicazione: (hashTransazione: string) => Promise<object|null>}}
 */
export function collegaContratto(nodiAggiuntivi = []) {
  const nodo = createPublicClient({
    chain: RETE,
    transport: fallback([...nodiAggiuntivi, ...NODI_PUBBLICI].map(url => http(url, { timeout: 10_000 }))),
  })
  return {
    firmatario: (idLocale) => nodo.readContract({
      address: CONTRATTO, abi: ABI, functionName: 'firmatario', args: [BigInt(idLocale)],
    }),
    pubblicataIl: (idLocale, radice) => nodo.readContract({
      address: CONTRATTO, abi: ABI, functionName: 'pubblicataIl', args: [BigInt(idLocale), radice],
    }),
    pubblicazione: (hashTransazione) => leggiPubblicazione(nodo, hashTransazione),
  }
}
