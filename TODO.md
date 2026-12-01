# TODO — Migrazione del backend a Supabase

Piano deciso il 19/10/2026. Obiettivo: TripHub oggi è lento perché ogni chiamata passa da
Apps Script (1–3 secondi, e le scritture sono serializzate da `LockService`).
Si sostituisce **solo il backend**. Il frontend resta vanilla, senza build: `index.html` rimane
un file che si pubblica copiandolo, come spiegato nella sezione "Perché un solo file" del README.

Il punto che rende fattibile il piano: tutta la rete passa da `api(action, payload)` in `index.html`
(riga ~88), la stessa funzione che la modalità demo intercetta. Si riscrive quella e il resto
delle 7.200 righe non si tocca.

## 0. Decisioni da prendere prima di iniziare

- [ ] **Progetto Supabase separato** da CheMetto (consigliato: se CheMetto viene abbandonato o cambia,
      TripHub non ne risente) oppure schema separato nello stesso progetto. Il piano gratuito ammette
      un numero limitato di progetti attivi: verificarlo al momento della creazione
- [ ] Servizio email per i promemoria (es. Resend, piano gratuito)

## 1. Schema del database

- [ ] Una tabella per ogni tab di `SCHEMA` in `Codice.gs`: `viaggi`, `partecipanti`, `voli`, `alloggi`,
      `spese`, `pagamenti`, `cose_da_fare`, `cosa_portare`, `contatti`, `info_dest`, `commenti`, `rubrica`
- [ ] Tipi veri al posto delle stringhe: `date`, `time`, `numeric` per gli importi, `boolean` per
      `scelto`/`spuntato`/`confermata`. Oggi `TEXT_COLS` forza tutto a testo per colpa di Sheets
- [ ] Chiavi esterne `viaggio_id → viaggi.id` con `on delete cascade` (sostituisce `deleteTrip`)
- [ ] Campi multi-valore (`paganti`, `persone`) come array o tabelle di collegamento, da decidere
      guardando come li legge `index.html`
- [ ] Migrazioni con Supabase CLI fin dal primo giorno (`supabase/migrations/`), non dal SQL Editor

## 2. Accesso con codice di viaggio

Oggi: il client manda un `token`; `Codice.gs` lo confronta con `Viaggi.codice` (senza distinguere
maiuscole e minuscole) o con il codice amministratore nelle Script Properties.

- [ ] Login **anonimo** di Supabase all'apertura dell'app
- [ ] Tabella `iscrizioni (user_id, viaggio_id)` e funzione RPC `entra_con_codice(codice)`
      (`security definer`, con `set search_path`) che iscrive l'utente ai viaggi con quel codice
- [ ] Regole RLS su ogni tabella: lettura e scrittura solo se esiste un'iscrizione al `viaggio_id`
- [ ] Ruolo amministratore: tabella `admin (user_id)` o claim; serve per `delete_trip`, `export`,
      `import` e per la `rubrica`
- [ ] **`rubrica` contiene dati personali** (data e luogo di nascita, documenti): RLS solo admin,
      nessuna eccezione
- [ ] Il codice non deve mai poter essere letto da chi non è admin (oggi `Codice.gs` lo impedisce:
      mantenere lo stesso comportamento)

## 3. Riscrivere `api()`

- [ ] Caricare `supabase-js` da CDN (niente build)
- [ ] Mappare le azioni di `handle()` in `Codice.gs` su chiamate Supabase:
      `list`/`all` → select; `create`/`update`/`delete` e versioni `_many` → insert/update/delete;
      `replace_group`, `set_scelta`, `merge_groups`, `set_flags` → funzioni RPC in Postgres,
      perché devono essere atomiche (oggi lo sono grazie a `LockService`)
- [ ] Mantenere la stessa forma di risposta e gli stessi errori (`AuthError`, `forbidden…`),
      così le viste non cambiano
- [ ] La modalità demo resta com'è: intercetta `api()` prima della rete

## 4. Promemoria email

Oggi: `sendDigest()` gira ogni giorno alle 8 (Europe/Rome) con un trigger Apps Script
(`installDigestTrigger`, riga ~1059 di `Codice.gs`).

- [ ] Riscrivere la logica di `sendDigest()` come Edge Function
- [ ] Pianificarla con `pg_cron` (attenzione: cron in UTC, quindi 6:00 o 7:00 a seconda dell'ora legale)
- [ ] Invio tramite il servizio email scelto al punto 0

## 5. Migrazione dei dati

- [ ] Esportare con l'azione `export` già esistente (solo admin)
- [ ] Script che converte l'export JSON in insert SQL, sistemando i tipi (date, numeri, booleani)
- [ ] Verifica: stessi totali in preventivo e saldi prima e dopo, su ogni viaggio

## 6. Keep-alive

TripHub si usa a ondate, e Supabase mette in pausa i progetti gratuiti dopo 7 giorni di inattività.

- [ ] Job gratuito su **cron-job.org** (non GitHub Actions, che disattiva i workflow pianificati dopo
      60 giorni senza attività nel repo) che ogni 3 giorni chiama `/rest/v1/viaggi?select=id&limit=1`
      con l'header `apikey`. Lo stesso servizio pinga anche CheMetto (vedi `TODO.md` di quel repo)

## 7. Dopo la migrazione

- [ ] Commenti in tempo reale con Supabase Realtime (oggi si vedono solo ricaricando)
- [ ] Aggiornare la sezione "Architettura" del README e il diagramma mermaid
- [ ] `Codice.gs` tenuto per un periodo come riserva, poi rimosso
- [ ] Aggiornare `test.html` per le funzioni toccate
