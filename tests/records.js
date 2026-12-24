// Record safety: move from old storage, backups/restore, delete, locked visits.
const {chromium}=require('playwright');const fs=require('fs');const path=require('path');
const root=path.join(__dirname,'..');const url='file://'+path.join(root,'index.html');
let failed=0;const ok=(c,m)=>{if(!c){failed++;console.log('  FAIL',m)}};
(async()=>{const b=await chromium.launch();console.log('records');
  // 1. records saved in the old small storage are moved to the large storage, once, intact
  const old={v:1,settings:{dr:'Dr. Old',quals:'',reg:'',clinic:'',address:'',phone:'',timings:'',footer:'',nextNo:3,customTests:[],myDrugs:[]},
    patients:[{id:'o1',uhid:'NR-00001',name:'Old Record',age:50,sex:'M',phone:'9811111111',address:'',createdAt:'2026-05-01T09:00:00Z',labs:{'2026-05-01':{cr:'1.9'}}},
              {id:'o2',uhid:'NR-00002',name:'Second Old',age:40,sex:'F',phone:'9822222222',address:'',createdAt:'2026-05-02T09:00:00Z',labs:{}}],
    visits:[{id:'ov1',patientId:'o1',date:'2026-05-01',vitals:{bp:'140/90'},complaints:'',diagnosis:['CKD stage 3a'],rx:[{drug:'Tab. Amlodipine 5 mg',freq:'1-0-0',timing:'After food',dur:'1 month',note:''}],advice:[],testsAdvised:'',followUp:'',notes:''}]};
  const ctx=await b.newContext({viewport:{width:1280,height:900},acceptDownloads:true});await ctx.route(/cdnjs|jsdelivr|fonts\./,r=>r.abort());
  await ctx.addInitScript(o=>{if(!sessionStorage.getItem('seeded')){sessionStorage.setItem('seeded','1');localStorage.setItem('nephrorx-v1',JSON.stringify(o))}},old);
  const pg=await ctx.newPage();const errs=[];pg.on('pageerror',e=>errs.push(e.message));
  await pg.goto(url);await pg.waitForSelector('.pitem');
  ok(await pg.isVisible('.pitem >> text=Old Record')&&await pg.isVisible('.pitem >> text=Second Old'),'old records appear');
  ok(await pg.evaluate(()=>localStorage.getItem('nephrorx-v1')===null&&!!localStorage.getItem('nephrorx-moved')),'old small storage emptied after a checked move');
  await pg.reload();await pg.waitForSelector('.pitem');ok(await pg.isVisible('.pitem >> text=Old Record'),'records still there after reopening');
  // 2. backup reminder, records backup, restore with confirmation
  ok(await pg.isVisible('#bkpill'),'backup reminder shows when no backup made');
  await pg.click('.top [data-a=settings] >> nth=-1');
  const [d]=await Promise.all([pg.waitForEvent('download'),pg.click('[data-a=exportRec]')]);const bk=path.join(root,'node_modules','.records-test.json');fs.copyFileSync(await d.path(),bk);
  await pg.waitForTimeout(500);ok(!(await pg.isVisible('#bkpill')),'reminder gone after backup');
  ok(JSON.parse(fs.readFileSync(bk,'utf8')).patients.length===2,'backup file has the records');
  await pg.click('#modal [data-a=close]');
  // 3. locked old visit, amend
  await pg.click('.pitem >> text=Old Record');await pg.click('[data-a=openV] >> nth=0');
  ok(await pg.isVisible('[data-a=amend]')&&await pg.isDisabled('#v_bp')&&await pg.isDisabled('[data-rx="0"][data-rf="drug"]'),'old visit is locked');
  ok(!(await pg.isDisabled('[data-lab="2026-05-01"][data-k=cr]')),'lab values still editable');
  await pg.click('[data-a=amend]');ok(!(await pg.isDisabled('#v_bp')),'amend unlocks');
  await pg.fill('#v_bp','150/95');await pg.click('.actions [data-a=preview]');
  ok((await pg.textContent('#paperbox')).includes('Amended:'),'prescription shows Amended');await pg.click('#modal [data-a=close]');
  // 4. delete a visit, delete a patient
  await pg.click('[data-a=newVisit]');await pg.fill('#v_bp','130/80');await pg.waitForTimeout(400);
  const nBefore=await pg.$$eval('[data-a=openV]',e=>e.length);
  await pg.click('[data-a=delVisit]');await pg.click('[data-a=delVisit]');
  ok(await pg.$$eval('[data-a=openV]',e=>e.length)===nBefore-1,'visit deleted');
  await pg.click('.pitem >> text=Second Old');await pg.click('[data-a=editPatient] >> nth=-1');await pg.click('[data-a=delPatient]');await pg.click('[data-a=delPatient2]');
  await pg.waitForTimeout(400);ok(!(await pg.isVisible('.pitem >> text=Second Old')),'patient deleted');
  await pg.reload();await pg.waitForSelector('.pitem');ok(!(await pg.isVisible('.pitem >> text=Second Old')),'deletion kept after reopening');
  // restore puts the backup back, after showing what it replaces
  await pg.click('.top [data-a=settings] >> nth=-1');await pg.setInputFiles('#imp',bk);
  await pg.waitForSelector('[data-a=restoreGo]');ok((await pg.textContent('#bk')).includes('replaces all 1 patients'),'restore says what it replaces');
  await pg.click('[data-a=restoreGo]');await pg.waitForTimeout(500);
  ok(await pg.isVisible('.pitem >> text=Second Old'),'restore brought the patient back');
  await pg.reload();await pg.waitForSelector('.pitem');ok(await pg.isVisible('.pitem >> text=Second Old'),'restored records kept after reopening');
  ok(errs.length===0,'no script errors '+errs.join('; '));fs.unlinkSync(bk);
  await b.close();console.log(failed?`${failed} check(s) failed`:'All checks passed');process.exit(failed?1:0)})();
