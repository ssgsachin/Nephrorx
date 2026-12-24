// Practice features: Today screen, fees & receipts, signature & logo, vitals graphs, dialysis/transplant profile, PIN lock.
const {chromium}=require('playwright');const fs=require('fs');const path=require('path');
const root=path.join(__dirname,'..'),nm=path.join(root,'node_modules');const url='file://'+path.join(root,'index.html');
let failed=0;const ok=(c,m)=>{if(!c){failed++;console.log('  FAIL',m)}};
const iso=d=>new Date(d-new Date().getTimezoneOffset()*6e4).toISOString().slice(0,10);const T=iso(new Date()),Y=iso(new Date(Date.now()-864e5));
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:1280,height:900},acceptDownloads:true});
  for(const [re,f] of [[/html2canvas/,'html2canvas/dist/html2canvas.min.js'],[/jspdf/,'jspdf/dist/jspdf.umd.min.js'],[/qrcode-generator/,'qrcode-generator/qrcode.js']])await ctx.route(re,r=>r.fulfill({body:fs.readFileSync(path.join(nm,f)),contentType:'text/javascript'}));
  await ctx.route(/fonts\./,r=>r.abort());
  const pg=await ctx.newPage();const errs=[];pg.on('pageerror',e=>errs.push(e.message));await pg.goto(url);await pg.waitForSelector('.pitem');console.log('practice');
  // a signature photo: dark scribble on white paper
  const sig=path.join(nm,'.sig-test.png');const sp=await ctx.newPage();await sp.setContent('<canvas id=c width=400 height=160></canvas><script>const x=c.getContext("2d");x.fillStyle="#fdfdfb";x.fillRect(0,0,400,160);x.strokeStyle="#1a237e";x.lineWidth=4;x.beginPath();x.moveTo(40,110);x.bezierCurveTo(90,20,140,150,200,70);x.bezierCurveTo(240,30,300,140,360,60);x.stroke()</script>');
  await (await sp.$('#c')).screenshot({path:sig});await sp.close();
  // settings: fees, signature, logo
  await pg.click('.top [data-a=settings] >> nth=-1');await pg.fill('#s_feeNew','500');await pg.fill('#s_feeFollow','300');
  await pg.setInputFiles('#sig_in',sig);await pg.waitForSelector('#sigprev img');
  await pg.setInputFiles('#logo_in',path.join(root,'icon-180.png'));await pg.waitForSelector('#logoprev img');
  await pg.click('#modal [data-a=saveSettings]');
  // a new patient: fee, receipt
  await pg.click('.top [data-a=newPatient]');await pg.fill('#pf_name','Fee Test');await pg.fill('#pf_age','40');await pg.click('[data-sex=M]');await pg.fill('#pf_phone','9600000001');await pg.click('#pform button[type=submit]');
  ok(await pg.getAttribute('#b_fee','placeholder')==='500','new-patient fee suggested');
  await pg.fill('#v_bp','150/92');await pg.fill('#v_wt','61');await pg.fill('#v_fu',T);await pg.press('#v_fu','Tab');
  await pg.click('[data-a=pay][data-m=UPI]');ok(await pg.isVisible('.tag.paid >> text=PAID · UPI · R-00001'),'marked paid with a receipt number');
  await pg.click('[data-a=receipt]');const rc=await pg.textContent('#modal .paper');ok(rc.includes('R-00001')&&rc.includes('₹500')&&rc.includes('UPI'),'receipt shows number, amount, mode');
  ok(await pg.isVisible('#modal .paper .sigimg')&&await pg.isVisible('#modal .paper .logo'),'signature and logo on the receipt');
  await pg.click('#modal [data-a=pdf][data-kind=receipt]');await pg.waitForFunction(()=>/Ready|could not/.test(document.querySelector('#pdf_st').textContent),null,{timeout:30000});
  ok(/Ready: Receipt_/.test(await pg.textContent('#pdf_st')),'receipt PDF');await pg.click('#modal [data-a=close]');
  await pg.click('.actions [data-a=preview]');ok(await pg.isVisible('#paperbox .sigimg')&&await pg.isVisible('#paperbox .logo'),'signature and logo on the prescription');
  await pg.uncheck('[data-pp=sign]');ok(!(await pg.isVisible('#paperbox .sigimg')),'signature can be left off');await pg.check('[data-pp=sign]');await pg.click('#modal [data-a=close]');
  // dialysis profile
  await pg.click('summary.h2s');await pg.selectOption('[data-rp=type]','hd');await pg.selectOption('[data-rp="hd.perWeek"]','3');await pg.selectOption('[data-rp="hd.access"]','AV fistula');
  await pg.fill('[data-rp="hd.dryWt"]','58');await pg.press('[data-rp="hd.dryWt"]','Tab');
  const act=()=>pg.evaluate(()=>document.activeElement&&(document.activeElement.id||document.activeElement.dataset.rp||''));
  await pg.focus('#v_pulse');await pg.keyboard.press('Tab');ok(await act()==='v_bp','Tab: pulse to BP');
  await pg.keyboard.press('Tab');ok(await act()==='v_wt','Tab: BP to weight');
  await pg.keyboard.press('Enter');ok(await act()==='v_ht','Return: weight to height');
  await pg.keyboard.press('Shift+Tab');ok(await act()==='v_wt','Shift+Tab goes back');
  await pg.focus('#v_rbs');await pg.keyboard.press('Tab');ok(await act()==='v_cc','Tab: last vital to chief complaints');
  await pg.focus('[data-rp="hd.since"]');await pg.keyboard.press('Tab');ok(await act()==='hd.perWeek','Tab: dialysis date to sessions dropdown');
  await pg.keyboard.press('Tab');ok(await act()==='hd.unit','Tab: dropdown to dialysis unit');
  await pg.keyboard.press('Enter');ok(await act()==='hd.access','Return: unit to access dropdown');
  await pg.click('.actions [data-a=preview]');ok((await pg.textContent('#paperbox')).includes('Haemodialysis 3×/week')&&(await pg.textContent('#paperbox')).includes('dry weight 58 kg'),'dialysis details printed');await pg.click('#modal [data-a=close]');
  // vitals graphs
  await pg.click('[data-a=labView][data-v=graphs]');ok(await pg.isVisible('.chart >> text=Blood pressure')&&await pg.isVisible('.chart >> text=Weight'),'BP and weight graphs');
  ok((await pg.textContent('.charts')).includes('dry weight 58'),'dry weight line on the weight graph');await pg.click('[data-a=labView][data-v=table]');
  // follow-up fee falls back to the new-patient fee when not set; no ₹0 payments
  await pg.click('.top [data-a=settings] >> nth=-1');await pg.fill('#s_feeFollow','');await pg.click('#modal [data-a=saveSettings]');
  await pg.click('.pitem >> text=Ramesh Patil');ok(await pg.getAttribute('#b_fee','placeholder')==='500','follow-up uses the new-patient fee when no follow-up fee is set');
  await pg.click('.top [data-a=settings] >> nth=-1');await pg.fill('#s_feeNew','');await pg.click('#modal [data-a=saveSettings]');
  await pg.click('.pitem >> text=Ramesh Patil');await pg.click('[data-a=pay][data-m=Cash]');ok(await pg.isVisible('#status >> text=Enter the fee first'),'no payment recorded without a fee');
  await pg.click('.top [data-a=settings] >> nth=-1');await pg.fill('#s_feeNew','500');await pg.fill('#s_feeFollow','300');await pg.click('#modal [data-a=saveSettings]');
  // a second patient who missed a follow-up
  await pg.click('.top [data-a=newPatient]');await pg.fill('#pf_name','Missed Test');await pg.fill('#pf_age','60');await pg.click('[data-sex=F]');await pg.fill('#pf_phone','9600000002');await pg.click('#pform button[type=submit]');
  await pg.fill('#v_fu',Y);await pg.press('#v_fu','Tab');await pg.click('[data-a=pay][data-m=Cash]');
  // Today screen
  await pg.click('.top [data-a=today]');const home=await pg.textContent('#main');
  ok(home.includes('Fee Test')&&/Follow-ups due today[\s\S]*Fee Test/.test(home),'follow-up due today listed');
  ok(/Missed follow-ups[\s\S]*Missed Test/.test(home),'missed follow-up listed');
  ok(home.includes('₹1,000')&&home.includes('UPI ₹500')&&home.includes('Cash ₹500'),'today’s collection by payment mode');
  ok(await pg.isVisible('#main a.btn >> text=WhatsApp reminder'),'WhatsApp reminder offered');
  // PIN lock
  await pg.click('.top [data-a=settings] >> nth=-1');await pg.fill('#pin_a','1234');await pg.fill('#pin_b','1234');await pg.click('[data-a=pinSet]');
  await pg.waitForFunction(()=>/PIN set/.test(document.querySelector('#pin_st').textContent));await pg.click('#modal [data-a=close]');await pg.waitForTimeout(500);
  await pg.reload();await pg.waitForSelector('#lock:not([hidden])');ok(true,'app opens locked');
  for(const k of '1111')await pg.click(`[data-pin="${k}"]`);ok((await pg.textContent('#lockmsg')).includes('Wrong PIN'),'wrong PIN refused');
  for(const k of '1234')await pg.click(`[data-pin="${k}"]`);ok(await pg.isHidden('#lock'),'right PIN opens the app');
  ok(errs.length===0,'no script errors '+errs.join('; '));fs.unlinkSync(sig);
  await b.close();console.log(failed?`${failed} check(s) failed`:'All checks passed');process.exit(failed?1:0)})();
