/**
 * Genera le schermate del README in docs/.
 *
 * Girano sulla demo (?demo), quindi i dati sono quelli inventati e le
 * immagini si possono rifare quando l'interfaccia cambia:
 *
 *   npm install --no-save playwright && npx playwright install chromium
 *   node scripts/screenshots.mjs
 *
 * Le date della demo sono relative a oggi, quindi le schermate rifatte
 * mostreranno date diverse: e' voluto, la demo non scade.
 */
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { chromium } from 'playwright';

const RADICE = process.cwd();
const TIPI = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
};

const server = createServer(async (req, res) => {
  const percorso = decodeURIComponent(req.url.split('?')[0]);
  if (!normalize(join(RADICE, percorso)).startsWith(normalize(RADICE))) {
    res.writeHead(403).end('vietato'); return;
  }
  try {
    const file = percorso === '/' ? '/index.html' : percorso;
    res.writeHead(200, { 'Content-Type': TIPI[extname(file)] || 'application/octet-stream' });
    res.end(await readFile(join(RADICE, file)));
  } catch { res.writeHead(404).end('non trovato'); }
});
const porta = await new Promise((ok) => server.listen(0, '127.0.0.1', () => ok(server.address().port)));
const base = `http://127.0.0.1:${porta}`;

await mkdir('docs', { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({
  viewport: { width: 1340, height: 1000 },
  deviceScaleFactor: 2,          // nitide anche sugli schermi densi
});

// la visita guidata e' rumore in una schermata, e l'identita' serve ai commenti
await page.addInitScript(() => {
  localStorage.setItem('triphub_tour_v1_admin', '1');
  localStorage.setItem('triphub_tour_v1_trip', '1');
  localStorage.setItem('triphub_me_v-demo', 'p1');
});

let n = 0;
/**
 * Cambiare solo l'hash NON ricarica la pagina, e un modal rimasto aperto
 * finirebbe sopra la schermata dopo: un contatore nella query forza un
 * caricamento vero ogni volta.
 */
async function vai(sezione) {
  await page.goto(`${base}/index.html?demo&s=${++n}#/viaggio/v-demo/${sezione}`,
    { waitUntil: 'load' });
  await page.evaluate(() => {
    // barre di stato: vere in uso, rumore in una schermata
    document.getElementById('demobar')?.remove();
    document.getElementById('netbar')?.remove();
  });
  await page.waitForTimeout(1000);     // il tempo che i font del CDN arrivino
}

async function scatta(nome, locator) {
  await locator.waitFor({ state: 'visible' });
  await locator.screenshot({ path: `docs/${nome}.png` });
  const { width, height } = await locator.boundingBox();
  console.log(`docs/${nome}.png  ${Math.round(width)}x${Math.round(height)}`);
}

/** Ritaglia l'unione dei primi `quanti` blocchi di una sezione. */
async function scattaBlocchi(nome, quanti) {
  const box = await page.evaluate((q) => {
    const figli = [...document.getElementById('section').children].slice(0, q);
    // coordinate di pagina, non di viewport: il ritaglio deve poter prendere
    // anche quello che sta sotto la piega (insieme a fullPage)
    const sx = window.scrollX, sy = window.scrollY;
    const r = figli.map((e) => e.getBoundingClientRect());
    const x = Math.min(...r.map((b) => b.left)) + sx, y = Math.min(...r.map((b) => b.top)) + sy;
    return {
      x: x - 4, y: y - 4,
      width: Math.max(...r.map((b) => b.right)) + sx - x + 8,
      height: Math.max(...r.map((b) => b.bottom)) + sy - y + 8,
    };
  }, quanti);
  await page.screenshot({ path: `docs/${nome}.png`, clip: box, fullPage: true });
  console.log(`docs/${nome}.png  ${Math.round(box.width)}x${Math.round(box.height)}`);
}

// 1. Il programma: giorni, orari, l'avviso sulle sovrapposizioni
await vai('cosedafare');
await page.evaluate(() => setCdfView('lista'));
await page.waitForTimeout(500);
await scatta('programma', page.locator('#section'));

// 2. Il suggeritore: la cosa piu' caratteristica dell'app
await vai('cosedafare');
await page.evaluate(() => {
  setCdfView('idee');
  cdfSuggestModal(cdfIdeas(cdfRows())[0].id);
});
await page.waitForTimeout(800);
await scatta('suggerimento', page.locator('.modal.show .modal-content'));

// 3. I conti: quanto costa, quanto e' uscito, chi deve a chi, i movimenti
await vai('spese');
await scattaBlocchi('saldi', 3);

await browser.close();
server.close();
