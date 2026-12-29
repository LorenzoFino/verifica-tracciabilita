// Albero di Merkle dell'RFC 6962, solo la parte che serve a chi verifica:
// impronta della foglia e radice ricalcolata da una prova di inclusione
// (algoritmo dell'RFC 9162, 2.1.3.2).
//   foglia: SHA-256(0x00 || contenuto)    nodo: SHA-256(0x01 || sinistra || destra)
// È scritta di proposito in modo indipendente da quella del gestionale (usa lo
// SHA-256 di viem, non crypto.subtle): se una delle due sbagliasse, la verifica
// fallirebbe invece di confermare lo stesso errore. Funziona anche su una
// pagina aperta senza https, dove crypto.subtle non c'è.
import { concat, sha256, toBytes } from 'viem'

/**
 * Impronta della foglia di un evento.
 * @param {string} contenuto - testo esatto pubblicato
 * @returns {`0x${string}`}
 */
export function hashFoglia(contenuto) {
  return sha256(concat([Uint8Array.of(0), toBytes(contenuto)]), 'hex')
}

/**
 * @param {`0x${string}`} sinistra
 * @param {`0x${string}`} destra
 * @returns {`0x${string}`}
 */
export function hashNodo(sinistra, destra) {
  return sha256(concat(['0x01', sinistra, destra]), 'hex')
}

/**
 * Radice ricalcolata da una foglia e dalla sua prova.
 * @param {`0x${string}`} foglia
 * @param {number} indice - posizione della foglia
 * @param {number} numeroFoglie - foglie dell'albero
 * @param {`0x${string}`[]} percorso - impronte sorelle, dal basso verso l'alto
 * @returns {`0x${string}`|null} null se la prova non è coerente con posizione e numero di foglie
 */
export function radiceDaProva(foglia, indice, numeroFoglie, percorso) {
  if (!Number.isInteger(indice) || !Number.isInteger(numeroFoglie)) return null
  if (indice < 0 || indice >= numeroFoglie) return null
  let fn = indice
  let sn = numeroFoglie - 1
  let r = foglia
  for (const p of percorso) {
    if (sn === 0) return null
    if (fn % 2 === 1 || fn === sn) {
      r = hashNodo(p, r)
      while (fn % 2 === 0 && fn !== 0) { fn >>= 1; sn >>= 1 }
    } else {
      r = hashNodo(r, p)
    }
    fn >>= 1
    sn >>= 1
  }
  return sn === 0 ? r : null
}
