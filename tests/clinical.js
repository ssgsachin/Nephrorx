// Clinical accuracy: sex-specific ranges, adult eGFR, allergies, date of birth, duplicate warning, KDIGO stage.
const {chromium}=require('playwright');const path=require('path');
const url='file://'+path.join(__dirname,'..','index.html');
let failed=0;const ok=(c,m)=>{if(!c){failed++;console.log('  FAIL',m)}};
async function newPatient(pg,{name,age,dob,sex,phone,allergy}){await pg.click('.top [data-a=newPatient]');await pg.fill('#pf_name',name);
  if(dob)await pg.fill('#pf_dob',dob);else await pg.fill('#pf_age',String(age));await pg.click(`[data-sex=${sex}]`);if(phone)await pg.fill('#pf_phone',phone);
  if(allergy)await pg.fill('#pf_alg',allergy);await pg.click('#pform button[type=submit]')}
async function lab(pg,date,k,v){if(!(await pg.$(`[data-lab="${date}"][data-k=${k}]`))){await pg.fill('#lab_date',date);await pg.click('[data-a=addCol]')}await pg.fill(`[data-lab="${date}"][data-k=${k}]`,v)}
const cls=(pg,date,k)=>pg.$eval(`[data-lab="${date}"][data-k=${k}]`,e=>e.parentElement.className);
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:1280,height:900}});await ctx.route(/cdnjs|jsdelivr|fonts\./,r=>r.abort());
  const pg=await ctx.newPage();const errs=[];pg.on('pageerror',e=>errs.push(e.message));await pg.goto(url);await pg.waitForSelector('.pitem');console.log('clinical');
  await newPatient(pg,{name:'Woman Test',age:45,sex:'F',phone:'9700000001',allergy:'Sulfa drugs'});
  await lab(pg,'2026-11-01','hb','12.5');await lab(pg,'2026-11-01','cr','1.15');
  ok(!/lo|hi/.test(await cls(pg,'2026-11-01','hb')),'Hb 12.5 normal for a woman');ok(/hi/.test(await cls(pg,'2026-11-01','cr')),'creatinine 1.15 high for a woman');
  ok(await pg.isVisible('.alg >> text=Sulfa drugs'),'allergy shown on the patient page');
  await pg.click('.actions [data-a=preview]');ok((await pg.textContent('#paperbox .allergy')).includes('Sulfa drugs'),'allergy printed');await pg.click('#modal [data-a=close]');
  await newPatient(pg,{name:'Man Test',age:50,sex:'M',phone:'9700000002'});
  await lab(pg,'2026-11-01','hb','12.5');ok(/lo/.test(await cls(pg,'2026-11-01','hb')),'Hb 12.5 low for a man');
  await newPatient(pg,{name:'Child Test',age:12,sex:'M',phone:'9700000003'});
  await lab(pg,'2026-11-01','cr','0.8');ok((await pg.textContent('#eg_2026-11-01')).trim()==='','no eGFR for a child');
  await newPatient(pg,{name:'Dob Test',dob:'1980-01-15',sex:'F',phone:'9700000004'});
  const yrs=new Date().getFullYear()-1980-((new Date().getMonth()===0&&new Date().getDate()<15)?1:0);
  ok((await pg.textContent('.phead .meta')).includes(`${yrs} y`),'age worked out from date of birth');
  // duplicate mobile
  await pg.click('.top [data-a=newPatient]');await pg.fill('#pf_name','Someone Else');await pg.fill('#pf_age','30');await pg.click('[data-sex=M]');await pg.fill('#pf_phone','97000 00001');
  await pg.click('#pform button[type=submit]');ok((await pg.textContent('#pf_err')).includes('already registered to Woman Test'),'duplicate mobile warning');
  await pg.click('[data-a=openDup]');ok((await pg.textContent('.phead h1'))==='Woman Test','open the existing patient instead');
  // KDIGO stage on the sample patient (eGFR 26, urine ACR 640)
  await pg.click('.pitem >> text=Ramesh Patil');ok(await pg.isVisible('.tag.kd >> text=KDIGO CKD G4 A3'),'KDIGO stage shown');
  await pg.click('[data-a=addStage]');ok(await pg.isVisible('#dchips .chip.on >> text=CKD G4 A3'),'stage added to diagnosis');
  ok((await pg.textContent('#dxsel')).includes('CKD G4 A3')&&await pg.$eval('#dxsel',e=>parseFloat(getComputedStyle(e).fontSize)>=20),'chosen diagnoses shown large in their own section');
  await pg.click('.actions [data-a=preview]');ok(await pg.$eval('#paperbox .dxp',e=>+getComputedStyle(e).fontWeight>=700),'diagnosis bold on the prescription');await pg.click('#modal [data-a=close]');
  ok(errs.length===0,'no script errors '+errs.join('; '));
  await b.close();console.log(failed?`${failed} check(s) failed`:'All checks passed');process.exit(failed?1:0)})();
