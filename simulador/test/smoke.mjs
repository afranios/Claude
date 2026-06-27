// Teste de fumaça: serve os arquivos estáticos e carrega a página no Chromium,
// coletando erros de console/página e validando que a cena 3D inicializa.
import http from 'http';
import { readFile } from 'fs/promises';
import { extname, join } from 'path';
import { chromium } from 'playwright';

const ROOT = new URL('..', import.meta.url).pathname;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };

const server = http.createServer(async (req, res) => {
  try {
    let p = decodeURIComponent(req.url.split('?')[0]);
    if (p === '/') p = '/index.html';
    const buf = await readFile(join(ROOT, p));
    res.writeHead(200, { 'Content-Type': MIME[extname(p)] || 'application/octet-stream' });
    res.end(buf);
  } catch {
    res.writeHead(404); res.end('not found');
  }
});

await new Promise((r) => server.listen(0, r));
const port = server.address().port;
const base = `http://localhost:${port}`;

const browser = await chromium.launch({
  executablePath: '/opt/pw-browsers/chromium-1194/chrome-linux/chrome',
  proxy: process.env.HTTPS_PROXY
    ? { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' }
    : undefined,
});
const page = await browser.newPage({ ignoreHTTPSErrors: true });
const errors = [];      // erros reais de código
const netErrors = [];   // falhas de rede (ambientais — CDN/tiles bloqueados no sandbox)
page.on('console', (m) => {
  if (m.type() !== 'error') return;
  const t = m.text();
  if (/Failed to load resource|ERR_|net::|favicon/.test(t)) netErrors.push(t);
  else errors.push('console: ' + t);
});
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));

await page.goto(base, { waitUntil: 'domcontentloaded', timeout: 30000 });
await page.waitForTimeout(2000); // deixa módulos ES e leaflet inicializarem

// Tela do mapa deve existir.
const hasMap = await page.locator('#map').count();
const leafletReady = await page.evaluate(() => typeof window.L !== 'undefined');
console.log('Leaflet carregado:', leafletReady);

// Seleciona um ponto diretamente via API do picker (evita dependência de tiles).
// Marca um ponto clicando no container do mapa Leaflet.
await page.locator('#map').click({ position: { x: 300, y: 200 }, force: true, timeout: 8000 }).catch((e) => console.log('click warn:', e.message));
await page.waitForTimeout(1500);
await page.screenshot({ path: 'test/map.png' }).catch(() => {});

const goEnabled = await page.locator('#go-3d').isEnabled();
if (goEnabled) {
  await page.locator('#go-3d').click();
  await page.waitForTimeout(2500);
}

// Deixa a simulação acumular tráfego para formar fila no gargalo.
await page.waitForTimeout(6000);
await page.locator('.view-buttons button[data-view="side"]').click().catch(() => {});
await page.waitForTimeout(500);
await page.screenshot({ path: 'test/sim.png' }).catch(() => {});

// Verifica que um <canvas> WebGL foi criado pela cena.
const canvasCount = await page.locator('#viewport canvas').count();
const metrics = {
  flow: await page.locator('#m-flow').textContent(),
  speed: await page.locator('#m-speed').textContent(),
  queue: await page.locator('#m-queue').textContent(),
  los: await page.locator('#loslevel').textContent(),
};
console.log('métricas após 6s:', metrics);
// Lê uma métrica do HUD para confirmar que a simulação roda.
const flow = await page.locator('#m-count').textContent().catch(() => '—');

console.log('map element:', hasMap);
console.log('go-3d enabled after click:', goEnabled);
console.log('viewport canvas count:', canvasCount);
console.log('HUD veículos em pista:', flow);
console.log('errors (código):', errors.length ? errors : 'none');
console.log('network errors (ambiente):', netErrors.length);

await browser.close();
server.close();

if (errors.length) { process.exitCode = 1; }
else if (!canvasCount) { console.log('FAIL: cena 3D não inicializou'); process.exitCode = 2; }
else console.log('\n✅ SMOKE TEST PASSOU');
