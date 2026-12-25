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
  await pg.click('.top [data-a=settings] >> nth=-1');
  await pg.click('[data-a=sigPad]');const bx=await (await pg.$('#sigc')).boundingBox();await pg.mouse.move(bx.x+40,bx.y+bx.height/2);await pg.mouse.down();
  for(let i=1;i<=20;i++)await pg.mouse.move(bx.x+40+i*(bx.width-80)/20,bx.y+bx.height/2+Math.sin(i/2)*bx.height/4);await pg.mouse.up();
  await pg.click('[data-a=sigSave]');await pg.waitForSelector('#sigprev img');ok((await pg.textContent('#img_st')).includes('Signature saved'),'signature drawn on screen');
  await pg.uncheck('#s_preprinted');
  await pg.fill('#s_feeNew','500');await pg.fill('#s_feeFollow','300');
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
  // advice templates
  await pg.click('#atpls >> text=Low potassium diet');
  ok(await pg.isVisible('#achips .chip.on >> text=Do not use low-sodium salt substitutes; they contain potassium'),'advice template adds all its points');
  ok(await pg.isVisible('#atpls .chip.tpl.on >> text=Low potassium diet'),'template shown as added');
  await pg.click('[data-a=advTplSave]');await pg.fill('#atn_save','My potassium plan');await pg.click('[data-a=advTplSave2]');
  ok(await pg.isVisible('#atpls >> text=My potassium plan'),'own template saved from current advice');
  await pg.click('[data-a=advTplEdit]');const tid=await pg.$eval('#atpls .chip.tpl >> nth=-1',e=>e.dataset.id).catch(()=>null);
  const id=await pg.evaluate(()=>{const b=[...document.querySelectorAll('[data-a=atSave]')].pop();return b.dataset.id});
  await pg.fill(`#atn_${id}`,'My plan 2');await pg.fill(`#atl_${id}`,'Walk daily\nNo fruit juice');await pg.click(`[data-a=atSave][data-id="${id}"]`);
  ok((await pg.textContent(`#ats_${id}`)).includes('Saved'),'template edited');
  await pg.click(`[data-a=atDel][data-id="${id}"]`);await pg.click(`[data-a=atDel][data-id="${id}"]`);await pg.click('#modal [data-a=close]');
  ok(!(await pg.isVisible('#atpls >> text=My plan 2')),'template deleted');
  await pg.click('.actions [data-a=preview]');ok((await pg.textContent('#paperbox')).includes('Soak cut vegetables in warm water'),'template advice printed');await pg.click('#modal [data-a=close]');
  // route of administration
  await pg.fill('#drug_q','erythro');await pg.press('#drug_q','Enter');
  const ri=await pg.$$eval('#rxt tr',r=>r.length)-1;
  ok(await pg.inputValue(`[data-rx="${ri}"][data-rf="route"]`)==='SC','injection route taken from the name (s.c.)');
  await pg.fill('#drug_q','telmi');await pg.press('#drug_q','Enter');
  ok(await pg.inputValue(`[data-rx="${ri+1}"][data-rf="route"]`)==='Oral','tablet route: oral');
  await pg.selectOption(`[data-rx="${ri+1}"][data-rf="route"]`,'SL');
  // vaccinations
  await pg.click('summary.h2s >> text=Vaccinations');
  await pg.fill('#vc_v','Hepatitis B');await pg.fill('#vc_dose','Dose 1');await pg.fill('#vc_date','2026-01-12');await pg.click('[data-a=vacAdd]');
  await pg.fill('#vc_v','Influenza');await pg.fill('#vc_dose','Annual dose');await pg.fill('#vc_date','2026-10-05');await pg.click('[data-a=vacAdd]');
  ok(await pg.isVisible('#vaccbox >> text=Annual dose'),'vaccinations listed');
  // tests before next visit
  await pg.fill('#v_tests','S. creatinine, potassium');ok(await pg.$eval('#v_tests',e=>+getComputedStyle(e).fontWeight>=700),'tests box bold on screen');
  await pg.click('.actions [data-a=preview]');let pv=await pg.textContent('#paperbox');
  ok(/Route/.test(pv)&&pv.includes('SC')&&pv.includes('SL'),'route column printed');
  ok(pv.includes('Vaccinations: Hepatitis B: Dose 1 12/01/2026; Influenza: Annual dose 05/10/2026'),'vaccinations printed');
  ok(await pg.$eval('#paperbox .testp',e=>+getComputedStyle(e).fontWeight>=700),'tests before next visit bold on the print');
  await pg.uncheck('[data-pp=vacc]');ok(!(await pg.textContent('#paperbox')).includes('Vaccinations:'),'vaccinations can be left off');
  await pg.selectOption('#rx_lang','hi');ok((await pg.textContent('#paperbox')).includes('जीभ के नीचे'),'route translated for the patient');await pg.selectOption('#rx_lang','en');
  await pg.check('[data-pp=preprinted]');await pg.click('#modal [data-a=close]');await pg.click('.actions [data-a=preview]');
  ok(!(await pg.isChecked('[data-pp=vacc]')),'vaccination print choice remembered');await pg.check('[data-pp=vacc]');
  // pre-printed clinic paper
  ok(!(await pg.isVisible('#paperbox .lh'))&&/padding:\s*45mm/.test(await pg.getAttribute('#paperbox .paper','style')),'clinic paper: top 45 mm blank, no printed header');
  ok(await pg.isVisible('#paperbox .sigimg'),'signature printed on clinic paper');
  await pg.selectOption('#pv_mode','pdf');ok(await pg.isVisible('#paperbox .lh'),'WhatsApp PDF keeps the clinic header');
  await pg.click('#modal [data-a=close]');await pg.click('[data-a=receipt]');
  ok(!(await pg.isVisible('#rcbox .lh'))&&/padding:\s*45mm/.test(await pg.getAttribute('#rcbox .paper','style')),'receipt also leaves the top blank');await pg.click('#modal [data-a=close]');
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
