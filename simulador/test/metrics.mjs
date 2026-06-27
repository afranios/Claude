import http from 'http';
import { readFile } from 'fs/promises';
import { extname, join } from 'path';
import { chromium } from 'playwright';
const ROOT = new URL('..', import.meta.url).pathname;
const MIME = { '.html':'text/html','.js':'text/javascript','.css':'text/css' };
const server = http.createServer(async (req,res)=>{try{let p=decodeURIComponent(req.url.split('?')[0]);if(p==='/')p='/index.html';const b=await readFile(join(ROOT,p));res.writeHead(200,{'Content-Type':MIME[extname(p)]||'application/octet-stream'});res.end(b);}catch{res.writeHead(404);res.end();}});
await new Promise(r=>server.listen(0,r));
const port=server.address().port;
const browser=await chromium.launch({executablePath:'/opt/pw-browsers/chromium-1194/chrome-linux/chrome',proxy:{server:process.env.HTTPS_PROXY,bypass:'localhost,127.0.0.1'}});
const page=await browser.newPage({ignoreHTTPSErrors:true});
const perr=[]; page.on('pageerror',e=>perr.push(e.message));
await page.goto(`http://localhost:${port}`,{waitUntil:'domcontentloaded'});
await page.waitForTimeout(1500);
await page.locator('#map').click({position:{x:300,y:200},force:true});
await page.waitForTimeout(800);
await page.locator('#go-3d').click();
const read=async()=>({flow:await page.locator('#m-flow').textContent(),speed:await page.locator('#m-speed').textContent(),queue:await page.locator('#m-queue').textContent(),los:(await page.locator('#loslevel').textContent()).replace('Nível de serviço: ','')});

// Cenário 1: demanda alta padrão (sobrecarga)
await page.waitForTimeout(25000);
console.log('Sinalizado, demanda 3000:', await read());

// Cenário 2: reduzir demanda para abaixo da capacidade
await page.evaluate(()=>{const s=document.getElementById('cfg-demand');s.value=1800;s.dispatchEvent(new Event('input'));});
await page.locator('#apply-btn').click();
await page.waitForTimeout(22000);
console.log('Sinalizado, demanda 1800:', await read());

// Cenário 3: SEM sinalização adequada (mesma demanda 1800)
await page.locator('#cfg-nosign').check();
await page.locator('#apply-btn').click();
await page.waitForTimeout(22000);
console.log('SEM sinalização, demanda 1800:', await read());

console.log('pageerrors:', perr.length?perr:'none');
await browser.close();server.close();
