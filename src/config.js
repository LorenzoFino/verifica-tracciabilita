// Dati fissi della verifica. Stanno nel codice pubblico della pagina e non
// arrivano dal server del locale: se il server potesse indicare il contratto o
// la rete, potrebbe far controllare le radici su un contratto finto.
import { polygonAmoy } from 'viem/chains'

/** Rete di prova usata nel prototipo. */
export const RETE = polygonAmoy

/** Contratto RegistroRadici su Polygon Amoy. */
export const CONTRATTO = '0xcd19d0cd1c93f5a4ab46eaabc0a53eef7492f48a'

/** Locale di default, se l'indirizzo non ne indica uno. */
export const ID_LOCALE_PREDEFINITO = 1

/**
 * Nodi pubblici di Amoy, provati in ordine. Nessuno è del locale. Chi vuole può
 * aggiungere il proprio nodo con ?nodo=https://... nell'indirizzo.
 */
export const NODI_PUBBLICI = [
  'https://polygon-amoy-bor-rpc.publicnode.com',
  'https://rpc-amoy.polygon.technology',
]

/** Lettura pubblica degli eventi (Edge Function del gestionale della tesi). */
export const URL_LETTURA = import.meta.env?.VITE_URL_LETTURA
  ?? 'https://nwxypzjaywzavjrawgsg.supabase.co/functions/v1/verifica-piatto'

/** Pagina della transazione sull'esploratore della rete. */
export const ESPLORATORE_TRANSAZIONI = 'https://amoy.polygonscan.com/tx/'
