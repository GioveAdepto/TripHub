/**
 * Esegue la suite di test di TripHub in CI.
 *
 * test.html carica index.html?demo dentro un iframe e verifica le funzioni
 * pure contro il suo window: serve quindi un vero browser e un vero server
 * (da file:// il browser blocca l'accesso all'iframe).
 *
 * Il server statico e' scritto qui sotto con node:http invece di tirarsi
 * dentro un pacchetto in piu': una ventina di righe contro una dipendenza.
 *
 * Esce con codice 1 se anche un solo test fallisce, stampando quali.
 */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { chromium } from 'playwright';

const RADICE = process.cwd();
const TIPI = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.gs': 'text/plain; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
};

const server = createServer(async (req, res) => {
  // niente query string, niente uscite dalla radice
  const percorso = decodeURIComponent(req.url.split('?')[0]);
  const dentro = normalize(join(RADICE, percorso)).startsWith(normalize(RADICE));
  if (!dentro) { res.writeHead(403).end('vietato'); return; }
  try {
    const file = percorso === '/' ? '/index.html' : percorso;
    const dati = await readFile(join(RADICE, file));
    res.writeHead(200, { 'Content-Type': TIPI[extname(file)] || 'application/octet-stream' });
    res.end(dati);
  } catch {
    res.writeHead(404).end('non trovato');
  }
});

const porta = await new Promise((ok) => {
  server.listen(0, '127.0.0.1', () => ok(server.address().port));
});
const base = `http://127.0.0.1:${porta}`;
console.log(`server statico su ${base}`);

const browser = await chromium.launch();
const page = await browser.newPage();

// se la pagina esplode voglio saperlo in chiaro nel log della CI
const erroriPagina = [];
page.on('pageerror', (e) => erroriPagina.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') erroriPagina.push(m.text()); });

await page.goto(`${base}/test.html`, { waitUntil: 'load' });

// la suite finisce quando scrive il verdetto nel titolo
try {
  await page.waitForFunction(() => /^[✓✗]/.test(document.title), null, { timeout: 60_000 });
} catch {
  console.error('\n✗ la suite non ha prodotto un verdetto entro 60 secondi');
  console.error(await page.locator('#summary').innerText().catch(() => '(nessun riepilogo)'));
  erroriPagina.forEach((e) => console.error('  errore pagina:', e));
  await browser.close(); server.close();
  process.exit(1);
}

const esito = await page.evaluate(() => {
  const falliti = [...document.querySelectorAll('.suite')].flatMap((suite) => {
    const nome = suite.querySelector('h2')?.textContent ?? '?';
    return [...suite.querySelectorAll('.t.fail')].map((t) => ({
      suite: nome,
      test: t.querySelector('span:last-child')?.textContent ?? '?',
      perche: t.nextElementSibling?.classList.contains('why')
        ? t.nextElementSibling.textContent.trim() : '',
    }));
  });
  const m = document.title.match(/\((\d+)\/(\d+)\)/);
  return {
    passati: m ? Number(m[1]) : 0,
    totali: m ? Number(m[2]) : 0,
    riepilogo: document.querySelector('#summary')?.innerText ?? '',
    falliti,
  };
});

console.log(`\n${esito.riepilogo}`);
if (esito.falliti.length) {
  console.log('');
  for (const f of esito.falliti) {
    console.log(`  ✗ [${f.suite}] ${f.test}`);
    if (f.perche) console.log(f.perche.split('\n').map((r) => `      ${r}`).join('\n'));
  }
}
erroriPagina.forEach((e) => console.error('  errore pagina:', e));

await browser.close();
server.close();

const ok = esito.totali > 0 && esito.passati === esito.totali && !esito.falliti.length;
process.exit(ok ? 0 : 1);
