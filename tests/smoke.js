// End-to-end check of the main workflow on a laptop, iPad portrait, iPad landscape and a phone.
// Run: npm test   (needs Playwright + Chromium, pre-installed in Claude cloud sessions)
const {chromium,devices}=require('playwright');const fs=require('fs');const path=require('path');
const root=path.join(__dirname,'..');const nm=path.join(root,'node_modules');
const url='file://'+path.join(root,'index.html');
let failed=0;const ok=(c,m)=>{if(!c){failed++;console.log('  FAIL',m)}};
(async()=>{const b=await chromium.launch();
const views=[['laptop',{viewport:{width:1280,height:900}}],['ipad-portrait',devices['iPad (gen 7)']],['ipad-landscape',devices['iPad Pro 11 landscape']],['phone',devices['iPhone 13']]];
for(const [name,dev] of views){
  const ctx=await b.newContext({...dev,acceptDownloads:true});
  await ctx.route(/cdnjs\.cloudflare\.com.*html2canvas/,r=>r.fulfill({body:fs.readFileSync(path.join(nm,'html2canvas/dist/html2canvas.min.js')),contentType:'text/javascript'}));
  await ctx.route(/cdnjs\.cloudflare\.com.*jspdf/,r=>r.fulfill({body:fs.readFileSync(path.join(nm,'jspdf/dist/jspdf.umd.min.js')),contentType:'text/javascript'}));
  await ctx.route(/qrcode-generator/,r=>r.fulfill({body:fs.readFileSync(path.join(nm,'qrcode-generator/qrcode.js')),contentType:'text/javascript'}));
  await ctx.route(/fonts\.(googleapis|gstatic)/,r=>r.abort());
  const pg=await ctx.newPage();const errs=[];pg.on('pageerror',e=>errs.push(e.message));
  const click=s=>dev.hasTouch?pg.tap(s):pg.click(s);
  await pg.goto(url);console.log(name);
  // new patient
  await click('.top [data-a=newPatient]');
  await pg.fill('#pf_name','Test Patient');await pg.fill('#pf_age','45');await click('[data-sex=F]');await pg.fill('#pf_phone','9123456789');
  await click('#pf_consent');await click('#pform button[type=submit]');
  ok(await pg.isVisible('text=CONSENT ✓'),'consent recorded');
  // paste report
  await click('[data-a=paste]');
  await pg.fill('#pt_txt','Date: 20/11/2026\nSerum Creatinine 2.31 mg/dL 0.6 - 1.2\nPotassium 5.6 mmol/L\nHaemoglobin 9.8 g/dL\nHbA1c 7.2 %\n25-OH Vitamin D3 18.2 ng/mL\nBUN 40');
  await click('[data-a=readPaste]');
  const vals=Object.fromEntries(await pg.$$eval('[data-pk]',els=>els.map(e=>[e.dataset.pk,e.value])));
  ok(vals.cr==='2.31'&&vals.k==='5.6'&&vals.hb==='9.8'&&vals.hba1c==='7.2'&&vals.vitd==='18.2'&&vals.urea==='86','report reader values '+JSON.stringify(vals));
  ok(await pg.inputValue('#pt_date')==='2026-11-20','report date read');
  await click('[data-a=applyPaste]');
  ok((await pg.textContent('#eg_2026-11-20')).trim()==='26','eGFR CKD-EPI 2021 (F 45y cr 2.31 = 25.9 -> 26)');
  // medicines
  await pg.fill('#drug_q','telmi');await pg.press('#drug_q','Enter');
  await pg.fill('#drug_q','bicarb');await pg.press('#drug_q','Enter');
  ok(await pg.$$eval('#rxt tr',r=>r.length)===2,'two medicines added');
  ok(await pg.$$eval('#rxt select',a=>a.every(e=>e.getBoundingClientRect().width>=90)),'route, dose, timing and duration boxes wide enough to read');
  ok(await pg.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no sideways scrolling');
  if(dev.hasTouch)ok(await pg.$eval('#v_bp',e=>getComputedStyle(e).fontSize)==='16px','16px fields on touch (no iOS zoom)');
  // PDF
  await click('.actions [data-a=preview]');await click('#modal [data-a=pdf]');
  await pg.waitForFunction(()=>/Ready|could not/.test(document.querySelector('#pdf_st').textContent),null,{timeout:30000});
  ok(/Ready/.test(await pg.textContent('#pdf_st')),'PDF created');
  if(name.startsWith('ipad')){
    // on iPad, Print makes the PDF and opens the share menu (Print is in it)
    await click('#modal [data-a=close]');await click('.actions [data-a=preview]');await click('#modal [data-a=print]');
    await pg.waitForFunction(()=>/Ready|could not/.test(document.querySelector('#pdf_st').textContent),null,{timeout:30000});
    ok(/Ready/.test(await pg.textContent('#pdf_st'))&&/print/i.test(await pg.textContent('#pdf_act')),'iPad print goes through the PDF');
    await click('#modal [data-a=close]');
  }
  // reload keeps data
  await pg.reload();ok(await pg.isVisible('text=Test Patient'),'data kept after reload');
  if(name==='laptop'){
    // follow-up: last visit's medicines are ready
    await click('.pitem >> text=Test Patient');await click('[data-a=newVisit]');
    ok(await pg.$$eval('#rxt tr',r=>r.length)===2&&await pg.isVisible('[data-a=clearRx]'),'previous medicines ready at follow-up');
    await click('[data-a=rxDel][data-i="1"]');
    ok(await pg.isVisible('#sugg >> text=Your usual:')&&await pg.isVisible('#sugg >> text=Sodium bicarbonate'),'usual medicines offered');
    await click('#sugg >> text=Sodium bicarbonate');
    // smart suggestions + templates
    await pg.click('#v_cc');await pg.type('#v_cc','swel');
    await pg.click('#sg_cc >> text=Swelling of feet');
    ok((await pg.inputValue('#v_cc')).startsWith('Swelling of feet'),'complaint suggestion inserted');
    await pg.click('#sg_cc .pinbtn');
    await pg.fill('#p_hx','Diabetes since 8 years');
    // language on the prescription
    await click('.actions [data-a=preview]');
    await pg.selectOption('#rx_lang','mr');
    const paper=await pg.textContent('#paperbox');
    ok(paper.includes('सकाळी')&&paper.includes('जेवणानंतर')&&paper.includes('औषधे'),'Marathi on the prescription');
    ok(paper.includes('Past history')&&paper.includes('Diabetes since 8 years'),'past history printed');
    await pg.selectOption('#rx_lang','ta').catch(()=>{});
    for(const [l,word] of [['hi','सुबह'],['gu','સવારે'],['kn','ಬೆಳಿಗ್ಗೆ'],['ml','രാവിലെ'],['te','ఉదయం'],['or','ସକାଳେ'],['bn','সকালে'],['pa','ਸਵੇਰੇ'],['as','পুৱা']]){
      await pg.selectOption('#rx_lang',l);ok((await pg.textContent('#paperbox')).includes(word),'language '+l)}
    await pg.selectOption('#rx_lang','mr');
    await click('#modal [data-a=close]');
    // brand name over generic
    await pg.fill('[data-rx="0"][data-rf="brand"]','Telma 40');
    // custom dose ½-0-½ and "once in 15 days"
    await pg.selectOption('[data-rx="0"][data-rf="freq"]','__custom');
    await pg.fill('.cust[data-rf="freq"]','1/2-0-1/2');await pg.press('.cust[data-rf="freq"]','Enter');
    ok(await pg.inputValue('[data-rx="0"][data-rf="freq"]')==='½-0-½','custom dose saved as ½-0-½');
    await pg.selectOption('[data-rx="1"][data-rf="freq"]','Once in 15 days');
    await pg.selectOption('[data-rx="1"][data-rf="dur"]','__custom');await pg.fill('.cust[data-rf="dur"]','until potassium is normal');await pg.press('.cust[data-rf="dur"]','Enter');
    await click('.actions [data-a=preview]');
    let pap=await pg.textContent('#paperbox');
    ok(pap.includes('Telma 40')&&await pg.textContent('#paperbox .gen')==='Tab. Telmisartan 40 mg','brand printed with generic below');
    const sz=await pg.$eval('#paperbox .brandn',e=>{const b=getComputedStyle(e),g=getComputedStyle(e.nextElementSibling);return [parseFloat(b.fontSize),+b.fontWeight,parseFloat(g.fontSize)]});
    ok(sz[0]>=15&&sz[1]>=700&&sz[2]<=11,'brand name big and bold, generic small: '+sz.join('/'));
    ok(pap.includes('½-0-½')&&pap.includes('सकाळी ½')&&pap.includes('रात्री ½'),'half-tablet dose printed and translated');
    ok(pap.includes('दर 15 दिवसांनी एकदा'),'once in 15 days translated');
    ok(pap.includes('until potassium is normal')&&await pg.isVisible('#tr_box >> text=English only'),'custom duration printed, flagged for translation');
    // what to print
    ok(pap.includes('Investigations'),'lab table printed by default');
    await pg.uncheck('[data-pp=labs]');await pg.check('[data-pp=graphs]');await pg.uncheck('[data-pp=adv]');
    pap=await pg.textContent('#paperbox');
    ok(!pap.includes('Investigations')&&!pap.includes('Advice')&&await pg.isVisible('#paperbox .pcharts svg'),'print choices respected');
    await click('#modal [data-a=close]');await click('.actions [data-a=preview]');
    ok(!(await pg.isChecked('[data-pp=labs]')),'print choices remembered');
    await pg.check('[data-pp=labs]');await pg.uncheck('[data-pp=graphs]');await pg.check('[data-pp=adv]');
    // fewer investigation rows
    await pg.selectOption('[data-pp=labRows]','pick');
    for(const k of ['urea','na','k','hb','egfr'])await pg.click(`#pp_pick [data-k=${k}]`).catch(()=>{});
    let lt=await pg.textContent('#paperbox .lt');
    ok(lt.includes('S. Creatinine')&&!lt.includes('Haemoglobin')&&!lt.includes('Potassium'),'only chosen lab rows printed');
    await pg.selectOption('[data-pp=labRows]','abn');
    ok(!(await pg.textContent('#paperbox .lt')).includes('Sodium'),'normal results left out');
    await pg.selectOption('[data-pp=labRows]','all');await pg.check('[data-pp=labCompact]');
    ok(await pg.isVisible('#paperbox .lt2'),'compact two-column lab table');
    await pg.uncheck('[data-pp=labCompact]');
    // printing on a computer uses the browser's print
    await pg.evaluate(()=>{window.__printed=0;window.print=()=>{window.dispatchEvent(new Event('beforeprint'));window.__printed++}});
    await click('#modal [data-a=print]');
    ok(await pg.evaluate(()=>window.__printed)===1,'print opens the print window');
    await pg.emulateMedia({media:'print'});
    ok(await pg.isVisible('#printArea .paper')&&!(await pg.isVisible('#layout')),'only the prescription prints');
    await pg.emulateMedia({media:'screen'});
    await click('#modal [data-a=close]');
    // lab graphs
    await pg.fill('#lab_date','2026-10-01');await click('[data-a=addCol]');await pg.fill('[data-lab="2026-10-01"][data-k=cr]','2.0');
    await click('[data-a=labView][data-v=graphs]');
    ok(await pg.$$eval('.chart svg path',e=>e.length)>=1,'creatinine trend line drawn');
    await pg.click('.chart .hit >> nth=0',{force:true});ok(/01\/10\/2026: 2.0 mg\/dL/.test(await pg.textContent('.chart .tip')),'tap a dot shows its value');
    await click('[data-a=labView][data-v=table]');
    // separate lab trend report + its PDF
    await click('[data-a=labReport]');
    ok((await pg.textContent('#modal .paper')).includes('Lab trend report')&&await pg.isVisible('#modal .paper .pcharts svg'),'lab report with graphs');
    await click('#modal [data-a=pdf][data-kind=lab]');
    await pg.waitForFunction(()=>/Ready|could not/.test(document.querySelector('#pdf_st').textContent),null,{timeout:30000});
    ok(/Ready: Labs_/.test(await pg.textContent('#pdf_st')),'lab report PDF');
    await click('#modal [data-a=close]');
    await click('.actions [data-a=whatsapp]');
    ok((await pg.inputValue('#wa_txt')).includes('Telma 40 (Tab. Telmisartan 40 mg)'),'brand in WhatsApp message');
    await click('#modal [data-a=close]');
    await click('.actions [data-a=whatsapp]');
    ok((await pg.inputValue('#wa_txt')).includes('जेवणानंतर'),'WhatsApp message in Marathi');
    await click('#modal [data-a=close]');
    // referred by (patient details) and referred to (this visit)
    await click('[data-a=editPatient] >> nth=-1');
    await pg.selectOption('#pf_refch','Doctor');await pg.fill('#pf_refname','Dr. A. Shah, Physician');await click('#pform button[type=submit]');
    ok((await pg.textContent('.phead .meta')).includes('Ref: Dr. A. Shah, Physician'),'referring doctor shown');
    await pg.fill('#rf_name','Dr. R. Mehta');await pg.fill('#rf_spec','Cardiologist');await pg.fill('#rf_note','Echo and opinion');await click('[data-a=refAdd]');
    ok(await pg.isVisible('#refto_list >> text=Dr. R. Mehta'),'referral added');
    // margins and letterhead switch
    await click('.actions [data-a=preview]');
    const rpaper=await pg.textContent('#paperbox');
    ok(rpaper.includes('Ref. by: Dr. A. Shah, Physician')&&rpaper.includes('Referred to')&&rpaper.includes('Dr. R. Mehta (Cardiologist) – Echo and opinion'),'referrals printed');
    await pg.uncheck('[data-pp=preprinted]');
    ok(/padding:\s*12mm 15mm 12mm/.test(await pg.getAttribute('#paperbox .paper','style')),'default margins on the page');
    await pg.selectOption('[data-pp=mSide]','25');await pg.selectOption('[data-pp=mTop]','40');await pg.uncheck('[data-pp=lh]');
    ok(/padding:\s*40mm 25mm 12mm/.test(await pg.getAttribute('#paperbox .paper','style'))&&!(await pg.isVisible('#paperbox .lh')),'margins changed, clinic header off');
    await pg.evaluate(()=>{window.print=()=>{window.dispatchEvent(new Event('beforeprint'));window.__printed=(window.__printed||0)+1}});
    await click('#modal [data-a=print]');
    ok((await pg.textContent('#pagestyle')).includes('margin:40mm 25mm 12mm'),'print uses the chosen margins');
    await click('#modal [data-a=pdf]');
    await pg.waitForFunction(()=>/Ready|could not/.test(document.querySelector('#pdf_st').textContent),null,{timeout:30000});
    ok(/Ready/.test(await pg.textContent('#pdf_st')),'PDF with margins');
    await click('#modal [data-a=close]');await click('.actions [data-a=preview]');
    await pg.selectOption('[data-pp=mSide]','15');await pg.selectOption('[data-pp=mTop]','12');await pg.check('[data-pp=lh]');await click('#modal [data-a=close]');
    await click('.actions [data-a=whatsapp]');ok((await pg.inputValue('#wa_txt')).includes('Referred to: Dr. R. Mehta (Cardiologist)'),'referral in WhatsApp message');await click('#modal [data-a=close]');
    // next visit: saved doctor offered, settings summary
    ok(await pg.$eval('#dl_docs',d=>d.innerHTML.includes('Dr. R. Mehta')),'referred doctor remembered');
    await click('.top [data-a=settings]');ok(await pg.isVisible('#modal .mini >> text=Dr. A. Shah, Physician'),'referral summary');await click('#modal [data-a=close]');
    // scan photos
    await pg.setInputFiles('#ph_in',path.join(root,'icon-180.png'));
    await pg.waitForSelector('#files .thumb img');
    await click('#files .thumb');ok(!!(await pg.waitForSelector('.fullimg',{timeout:5000}).catch(()=>null)),'photo opens full size');
    await pg.fill('#fv_cap','Right kidney 9.1 cm');await click('[data-a=saveFile]');
    await pg.waitForSelector('#files >> text=Right kidney 9.1 cm');
    // templates list in settings
    await click('.top [data-a=settings]');ok(await pg.isVisible('#modal >> text=Swelling of feet'),'saved template listed');await click('#modal [data-a=close]');
    // links from the clinic website/app
    await pg.goto(url+'#patient?name=Asha%20Rao&phone=%2B91%2090000%2011111&age=50&sex=female');
    ok(await pg.inputValue('#pf_name')==='Asha Rao'&&await pg.inputValue('#pf_phone')==='9000011111','website link prefills New patient');
    ok(!(await pg.evaluate(()=>location.hash)),'patient details removed from the address bar');
    await click('#pf_consent');await click('#pform button[type=submit]');
    await pg.evaluate(()=>{location.hash='#patient?phone=9000011111'});
    await pg.waitForTimeout(200);
    ok((await pg.textContent('.phead h1'))==='Asha Rao','website link opens an existing patient');
    // website/app links + QR on the prescription and WhatsApp text
    await click('.top [data-a=settings]');
    await pg.fill('#s_website','www.example-clinic.in');await pg.fill('#s_bookLink','https://example-clinic.in/book');
    // CSV import
    await pg.setInputFiles('#imp_csv',{name:'p.csv',mimeType:'text/csv',buffer:Buffer.from('Name,Age,Gender,Mobile No,City\n"Kale, Sunita",62,Female,9822200000,Thane\nAsha Rao,50,F,9000011111,Thane\n,40,M,,\n')});
    await pg.waitForFunction(()=>/Added/.test(document.querySelector('#csv_st').textContent));
    ok(/Added 1 patient\..*Skipped 1 already.*Skipped 1 row/.test(await pg.textContent('#csv_st')),'CSV import: '+await pg.textContent('#csv_st'));
    await click('#modal [data-a=saveSettings]');
    ok(await pg.isVisible('text=Kale, Sunita'),'imported patient listed');
    await click('.actions [data-a=preview]');
    ok(await pg.isVisible('.paper .links .qr img'),'booking QR code on prescription');
    ok(/example-clinic\.in\/book/.test(await pg.textContent('.paper .links')),'booking link printed');
    await click('#modal [data-a=close]');await click('.actions [data-a=whatsapp]');
    ok(/Website: https:\/\/www\.example-clinic\.in/.test(await pg.inputValue('#wa_txt')),'links in WhatsApp message');
  }
  ok(errs.length===0,'no script errors '+errs.join('; '));
  await ctx.close();
}
// AI report reading, with a stand-in for the Claude app's AI
{const ctx=await b.newContext({viewport:{width:1280,height:900}});
  await ctx.route(/cdnjs|jsdelivr|fonts\./,r=>r.abort());
  await ctx.addInitScript(()=>{window.claude={use:async n=>{if(n!=='sample')return null;const f=async()=>({text:''});
    f.json=async(input,opts)=>{window.__imgs=(opts&&opts.images||[]).length;if(/^Translate/.test(input))return ['अनुवाद केलेला सल्ला'];
      return {reports:[{date:'2026-11-21',values:{cr:'3.1',k:'5.9',bogus:'1',hb:'nine'},other:[{name:'C3',value:'80',unit:'mg/dL'}]},{date:'2026-10-02',values:{cr:'2.8'},other:[]}]}};
    f.limits=async()=>({images:{maxCount:5,maxInputBytes:5e6,mediaTypes:['image/jpeg','image/png']}});return f}}});
  const pg=await ctx.newPage();const errs=[];pg.on('pageerror',e=>errs.push(e.message));
  await pg.goto(url);console.log('ai (simulated)');
  await pg.click('.top [data-a=newPatient]');await pg.fill('#pf_name','AI Patient');await pg.fill('#pf_age','60');await pg.click('[data-sex=M]');await pg.click('#pform button[type=submit]');
  await pg.click('[data-a=paste]');await pg.setInputFiles('#rp_photo',path.join(root,'icon-180.png'));
  await pg.waitForSelector('#rp_thumbs img');await pg.click('[data-a=readAI]');
  await pg.waitForSelector('.rev');
  ok(await pg.$$eval('.rev',r=>r.length)===2,'two report dates found');
  ok(await pg.evaluate(()=>window.__imgs)===1,'photo sent to AI');
  ok(await pg.$$eval('[data-pk]',e=>e.map(x=>x.dataset.pk).join())==='cr,k,cr','only valid values kept');
  await pg.click('[data-a=applyPaste]');
  await pg.waitForSelector('[data-lab="2026-11-21"][data-k=cr]');
  ok(await pg.inputValue('[data-lab="2026-11-21"][data-k=cr]')==='3.1'&&await pg.inputValue('[data-lab="2026-10-02"][data-k=cr]')==='2.8','AI values in the grid');
  ok(await pg.isVisible('th.tn >> text=C3'),'other test added as a new row');
  await pg.waitForSelector('#files .thumb');ok(true,'report photo kept in files');
  // translate own advice
  await pg.fill('#adv_add','Avoid star fruit');await pg.press('#adv_add','Enter');
  await pg.click('.actions [data-a=preview]');await pg.selectOption('#rx_lang','mr');await pg.click('[data-a=trAI]');
  await pg.waitForFunction(()=>document.querySelector('#paperbox').textContent.includes('अनुवाद केलेला सल्ला'));ok(true,'AI translation of own advice');
  ok(errs.length===0,'no script errors '+errs.join('; '));await ctx.close()}
await b.close();console.log(failed?`${failed} check(s) failed`:'All checks passed');process.exit(failed?1:0)})();
