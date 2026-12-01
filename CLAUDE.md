# TripHub — note per Claude

App per organizzare viaggi di gruppo. Frontend statico su GitHub Pages, backend
Google Apps Script, Google Sheets come database. **Niente build, niente
dipendenze a runtime: il deploy è copiare dei file.** Rispetta questo vincolo:
è la scelta centrale del progetto, non una mancanza.

## Dove sta cosa

| File | Cosa contiene |
|---|---|
| `index.html` | **Tutta** la SPA: sprite SVG, routing, viste, form, PDF, ICS, demo |
| `style.css` | Stili. Lo sprite delle icone sta in `index.html`, non qui |
| `Codice.gs` | Web App Apps Script: CRUD, accessi, batch, promemoria email |
| `test.html` | I test, senza framework |
| `scripts/screenshots.mjs` | Rigenera le schermate del README |
| `.github/` | CI: sintassi di `Codice.gs` + suite in Chromium |

`index.html` è un file solo da ~7.500 righe. È deliberato (vedi README). Non
proporre di spezzarlo senza che lo chieda l'utente.

## Come si prova

```bash
python -m http.server 8000
```

- `http://localhost:8000/?demo` — app con dati finti, **senza backend**. Tutta la
  rete passa da `api()`, la demo è un intercettore su quell'unica funzione.
- `http://localhost:8000/test.html` — i test. **Devono restare tutti verdi.**

Da `file://` i test non funzionano: il browser blocca l'accesso all'iframe.

## Convenzioni

- **Italiano** ovunque: interfaccia, commenti, messaggi di commit, PR.
- **Niente emoji nell'interfaccia.** Le icone sono uno sprite SVG inline in cima
  a `index.html`, si usano con `ico('nome')`. Restano solo: frecce `→` nelle
  rotte e nei bonifici, `★` nei voti, `▲▼` nell'ordinamento, e le emoji dentro
  il file `.ics` e nel testo copiato per WhatsApp (lì sono il linguaggio giusto).
- **Commenti che spiegano il perché**, non il cosa. Se una scelta ha un motivo
  non ovvio, scrivilo: buona parte del valore del codice sta lì.
- **Colonne nuove sempre in coda** nello schema di `Codice.gs`: i fogli esistenti
  non si devono mai disallineare.

## Flusso di lavoro

Branch + pull request, non commit diretti su `main`: il repo serve anche da
portfolio, e una PR con il ragionamento scritto dentro è l'artefatto che conta.
La CI gira su ogni PR e su `main`. **Non unire mai una PR senza che lo chieda
l'utente.**

## Dopo una modifica al backend

Se `Codice.gs` cambia, l'utente deve ricopiarlo su Apps Script e
**ridistribuire la Web App**. Se cambia lo schema, anche eseguire
`setupSheets()`. Diglielo esplicitamente: non è automatico.

## Trappole già incontrate

- **Gli heredoc di bash mangiano i backslash doppi.** Per toccare stringhe con
  escape usa lo strumento Edit, o scrivi lo script Python con Write e lancialo.
- **Il pannello del browser è spesso in secondo piano**: `requestAnimationFrame`
  non scatta e le transizioni CSS non avanzano. Gli screenshot forzano un
  disegno. Non costruire logica che dipende da rAF per posizionarsi.
- **Cambiare solo l'hash non ricarica la pagina**: in Playwright serve un
  parametro diverso nella query, altrimenti ti resta aperto il modal di prima.
- `let`/`const` di modulo **non** finiscono su `window`: dall'esterno (test,
  console) si leggono con `eval`, non come proprietà.
- Se crei un `.claude/launch.json` per il server di prova, **cancellalo prima
  del commit**.

## Cosa non fare

- Non aggiungere dipendenze a runtime né passi di build.
- Non reintrodurre emoji nell'interfaccia.
- Non mettere numeri di documento o codici fiscali nello schema: sono stati
  tolti apposta, il codice del viaggio gira su WhatsApp.
- Niente processo da grande team (template issue, changelog generati,
  conventional commits): su un repo solista si legge come cargo cult.
