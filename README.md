# Verifica della tracciabilità

Pagina pubblica che il cliente apre dal pulsante del menu digitale. È un sito
statico separato dal gestionale: il suo codice è pubblico e chiunque può
controllare cosa fa.

## Cosa controlla

Per ogni evento ricevuto (lotti del servizio e ultima versione di ogni lotto del piatto):

1. **Firma**: l'impronta del contenuto è firmata dalla chiave del locale. Vale la
   chiave che il contratto `RegistroRadici` registra oggi, oppure quella che ha
   pubblicato la radice, letta dalla ricevuta della transazione (con l'evento
   `RadicePubblicata` di quel locale e di quella radice). Così un cambio di
   chiave non fa risultare falsi gli eventi vecchi.
2. **Prova**: dalla prova di inclusione si ricalcola la radice dell'albero
   (RFC 6962, algoritmo di verifica dell'RFC 9162, 2.1.3.2).
3. **Blockchain**: quella radice è nel contratto, e il contratto dice quando è
   stata pubblicata. La radice si legge da un nodo pubblico, mai dal server del locale.

Controlla anche che gli eventi siano del piatto e del servizio chiesti. Il
servizio lo decide la pagina (quello in corso, oppure `data` e `turno`
nell'indirizzo), non il server. Contratto e rete sono scritti in `src/config.js`
e non arrivano dal server.

La verifica dice che i dati non sono stati cambiati dopo la pubblicazione. Non
dice che sono veri: li inserisce il locale.

Quando la verifica non riesce, la pagina non accusa nessuno: spiega che può
essere un guasto o una modifica fatta dopo la pubblicazione, e propone di
chiedere al personale e di scaricare la prova. Se invece non riesce a
raggiungere i dati o la blockchain, dice che la verifica non si è potuta fare,
che è un'altra cosa.

Dal lato del locale, l'Edge Function `controlla-pubblicazioni` rifà gli stessi
controlli sui dati salvati dopo ogni pubblicazione e ogni 6 ore, e il gestionale
mostra l'esito al ristoratore: un problema lo vede lui prima dei clienti.

## Indirizzo

```
/?piatto=3[&locale=1][&data=2026-12-17&turno=cena][&nodo=https://...]
```

Con `nodo` si usa prima un nodo scelto da chi verifica.

## Comandi

```
npm install
npm run dev          # http://localhost:5174/?piatto=3
npm run build        # sito statico in dist/
node strumenti/verifica-prova.mjs prova.json [--nodo https://...]
```

## Rifare il controllo a mano

Il pulsante "Scarica la prova" salva un file JSON con contenuto, firma, posizione
e prova di ogni evento. L'impronta della foglia si ottiene anche senza questa
pagina:

```
jq -j '.eventi[0].contenuto' prova.json > contenuto.txt
{ printf '\0'; cat contenuto.txt; } | shasum -a 256
```

Ogni nodo dell'albero è `SHA-256(0x01 || sinistra || destra)`. La radice
ottenuta va cercata con `pubblicataIl(idLocale, radice)` nel contratto, per
esempio dalla pagina del contratto su amoy.polygonscan.com.

## Limiti noti

- Se il server non manda la correzione più recente di un lotto, la pagina
  verifica la versione precedente, che è comunque vera e pubblicata. Il cliente
  vede la data di arrivo, non sa che esiste una correzione.
- La firma con la chiave vecchia vale solo se il nodo restituisce la ricevuta
  della transazione di pubblicazione.
- Le dichiarazioni ("Pesce solo fresco") si ricontrollano sui lotti pubblicati del
  servizio. Se il locale non conferma nessun lotto per un piatto di pesce, il
  gestionale non ricava la dichiarazione, ma la pagina da sola non può sapere che
  quel piatto era sul menu.
- La pagina è solo in italiano.
