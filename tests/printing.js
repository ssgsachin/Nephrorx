// Printing on every kind of device: iPad home-screen app (which reports itself as a Mac), computer where the
// print window does not open, computer where it does, and an iPad that cannot share files.
const {chromium,devices}=require('playwright');const fs=require('fs');const path=require('path');
const root=path.join(__dirname,'..'),nm=path.join(root,'node_modules');const url='file://'+path.join(root,'index.html');
let failed=0;const ok=(c,m)=>{if(!c){failed++;console.log('  FAIL',m)}};
async function ctxFor(b,opts,init){const ctx=await b.newContext(opts);
  for(const [re,f] of [[/html2canvas/,'html2canvas/dist/html2canvas.min.js'],[/jspdf/,'jspdf/dist/jspdf.umd.min.js'],[/qrcode-generator/,'qrcode-generator/qrcode.js']])await ctx.route(re,r=>r.fulfill({body:fs.readFileSync(path.join(nm,f)),contentType:'text/javascript'}));
  await ctx.route(/fonts\./,r=>r.abort());if(init)await ctx.addInitScript(init);return ctx}
async function openPreview(pg){await pg.goto(url);await pg.waitForSelector('.pitem');await pg.click('.pitem');await pg.click('.actions [data-a=preview]')}
const ready=pg=>pg.waitForFunction(()=>{const e=document.querySelector('#pdf_st');return e&&/Ready|could not/.test(e.textContent)},null,{timeout:30000}).then(()=>pg.textContent('#pdf_st'));
(async()=>{const b=await chromium.launch();console.log('printing');
  // 1. iPad home-screen app in desktop mode: Mac user agent, touch screen, standalone, window.print does nothing
  let ctx=await ctxFor(b,{viewport:{width:1180,height:820},hasTouch:true,userAgent:'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)'},
    ()=>{Object.defineProperty(navigator,'platform',{get:()=>'MacIntel'});Object.defineProperty(navigator,'maxTouchPoints',{get:()=>5});Object.defineProperty(navigator,'standalone',{get:()=>true});window.print=()=>{window.__printCalled=1}});
  let pg=await ctx.newPage();await openPreview(pg);await pg.click('#modal [data-a=print]');
  ok(/Ready/.test(await ready(pg))&&/print/i.test(await pg.textContent('#pdf_act')),'iPad home-screen app: Print makes the PDF and offers printing');
  ok(!(await pg.evaluate(()=>window.__printCalled)),'iPad: the ignored browser print is not used');
  ok(await pg.$eval('#pdf_act a',a=>a.hasAttribute('download')),'iPad without file sharing: PDF saved for the Files app');
  await ctx.close();
  // 2. computer where the print window does not open: falls back to the PDF
  ctx=await ctxFor(b,{viewport:{width:1280,height:900}},()=>{window.print=()=>{}});pg=await ctx.newPage();await openPreview(pg);
  await pg.click('#modal [data-a=print]');ok(/Ready/.test(await ready(pg)),'computer: no print window, so the PDF route opens by itself');await ctx.close();
  // 3. computer where the print window opens: no PDF detour
  ctx=await ctxFor(b,{viewport:{width:1280,height:900}},()=>{window.print=()=>{window.dispatchEvent(new Event('beforeprint'));window.__printed=1}});pg=await ctx.newPage();await openPreview(pg);
  await pg.click('#modal [data-a=print]');await pg.waitForTimeout(2000);
  ok(await pg.evaluate(()=>window.__printed)===1&&!(await pg.$('#pdf_st')),'computer: normal print window used');
  ok((await pg.textContent('#main')).length>0,'app still usable');
  // version label
  await pg.click('#modal [data-a=close]').catch(()=>{});await pg.click('.top [data-a=today]');ok(/App version \d\d-\d\d-\d{4}\.\w+/.test(await pg.textContent('#main')),'version label shown');
  await b.close();console.log(failed?`${failed} check(s) failed`:'All checks passed');process.exit(failed?1:0)})();
