// Exercise the public picker, source matching and session returns in real browser engines.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {chromium,webkit,devices} from 'playwright';
import {sampleArgus,sampleMorningstar,sampleRevenue} from './sample-pdf.mjs';
const server=spawn(process.execPath,['dev-server.mjs'],{env:{...process.env,PORT:'0'},stdio:['ignore','pipe','inherit']});
const engines={chromium:[chromium,'Pixel 7'],webkit:[webkit,'iPhone 13']};let passes=0;
try{
 const [out]=await once(server.stdout,'data');const origin=String(out).match(/http:\/\/127\.0\.0\.1:\d+/)[0];
 for(const name of (process.env.READER_ENGINES||'chromium,webkit').split(',')){
  const [engine,device]=engines[name],browser=await engine.launch(name==='chromium'?{executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||undefined,args:['--disable-dev-shm-usage']}:{});
  try{
   const page=await browser.newPage({...devices[device],reducedMotion:'reduce'}),sent=[],errors=[];
   page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
   page.on('request',r=>{if(!['GET','HEAD'].includes(r.method())||!r.url().startsWith(origin+'/')&&!/^(blob:|data:)/.test(r.url()))sent.push(r.method()+' '+r.url());});
   await page.addInitScript(()=>{window.openedReports=0;window.readPages=0;document.addEventListener('reader:report',()=>window.openedReports++);
    document.addEventListener('DOMContentLoaded',()=>{const s=document.querySelector('#status-pill');new MutationObserver(()=>{if(/Reading page \d+ of \d+/.test(s.textContent))window.readPages++;}).observe(s,{childList:true,subtree:true,characterData:true});});});
   await page.goto(origin);
   const tap=s=>page.locator(s).tap(),records=()=>page.evaluate(()=>window.desktopApi.listReports());
   async function load(n){await page.waitForFunction(n=>window.openedReports===n&&!document.querySelector('#open-pdf').disabled,n);}
   const closed=()=>page.waitForFunction(()=>!document.querySelector('#related-argus-dialog').open&&!history.state?.readerPanel&&!document.querySelector('#open-pdf').disabled);
   const source=(buffer,name='report.pdf')=>({name,mimeType:'application/pdf',buffer});
   async function pick(id,...files){const wait=page.waitForEvent('filechooser');await tap(id);await(await wait).setFiles(files);}
   const sheet=page.locator('#related-argus-dialog');
   const mark=s=>{passes++;console.log('PASS',name,device,s);};
   const m=source(sampleMorningstar()),analyst=source(sampleArgus('analyst')),quant=source(sampleArgus('a6')),options=source(sampleArgus('options'));
   await pick('#quick-open-pdf',m);await load(1);assert.ok(await page.evaluate(()=>window.readPages>0));const mid=(await records())[0].id;
   await pick('#toolbar-add-report',analyst);await load(2);const id=(await records()).find(r=>r.provider==='Argus').id;
   await pick('#toolbar-add-report',quant);await sheet.waitFor();assert.match(await sheet.innerText(),/Analyst · May 05, 2036/);assert.match(await sheet.innerText(),/A6 Quant · May 08, 2036/);
   assert.equal(await page.locator('#related-select').isVisible(),false);assert.equal((await records()).length,2);
   await page.waitForFunction(()=>!!history.state?.readerPanel);await page.goBack({waitUntil:'commit'});await closed();assert.equal((await records()).find(r=>r.id===id).documents.length,1);
   await pick('#toolbar-add-report',quant);await sheet.waitFor();await tap('#attach-related-argus');await load(3);await closed();
   const saved=(await records()).find(r=>r.id===id);assert.equal(saved.documents.length,2);assert.deepEqual(saved.documents.map(d=>d.reportDate),['May 05, 2036','May 08, 2036']);assert.equal((await records()).length,2);
   await page.locator('.argus-target-card .quoted-value').filter({hasText:'1,320.00'}).tap();
   await page.waitForFunction(()=>document.querySelector('#source-viewer').dataset.sourceType==='argus-a6'&&document.querySelector('#source-viewer').dataset.renderedPage==='1');
   await tap('#source-close');await page.waitForFunction(()=>!history.state?.readerPanel);
   mark('Add PDF recognizes another Argus source; Back cancels without mutation; attaching preserves both dates and the correct original');
   await pick('#toolbar-add-report',source(sampleArgus('analyst'),'renamed.pdf'),options);await sheet.waitFor();assert.match(await page.locator('#related-incoming').innerText(),/Already included/);
   await tap('#attach-related-argus');await load(4);await closed();assert.equal((await records()).find(r=>r.id===id).documents.length,3);
   await pick('#toolbar-add-report',source(sampleArgus('a6'),'download (2).pdf'));await load(5);
   assert.equal(await sheet.isVisible(),false);assert.equal((await records()).length,2);assert.equal((await records()).find(r=>r.id===id).documents.length,3);
   mark('renamed repeats and overlapping selections reuse the correct bundle, with no duplicate entry or replaced PDF');
   await tap('#toggle-sidebar');await page.evaluate(()=>window.readPages=0);await tap('[data-report-id="'+mid+'"]');await load(6);
   assert.equal(await page.evaluate(()=>window.readPages),0);await page.locator('#priority-grid .metric-name-link').filter({hasText:/^Revenue$/}).first().tap();
   assert.deepEqual(await page.locator('.series-value strong').allTextContents(),sampleRevenue);await page.locator('.metric-line').last().tap();
   await page.waitForFunction(()=>document.querySelector('#source-viewer').dataset.renderedPage==='2');assert.match(await page.locator('.source-evidence').innerText(),/17\.80/);
   await tap('#source-close');await tap('.metric-close');await page.waitForFunction(()=>!history.state?.readerPanel);
   mark('reopening Morningstar reads zero PDF pages before display while preserving all source values and their original evidence');
   await page.reload();await page.locator('#quick-open-pdf').waitFor();await pick('#quick-open-pdf',analyst);await load(1);assert.ok(await page.evaluate(()=>window.readPages>0));assert.equal((await records()).length,1);
   const may=(await records())[0].id;const later=source(sampleArgus('analyst',{date:'Jun 21, 2036',target:'$1,333.22'}));
   await pick('#toolbar-add-report',later);await load(2);assert.equal(await sheet.isVisible(),false);
   const june=(await records()).find(r=>r.id!==may).id;
   await pick('#toolbar-add-report',quant);await sheet.waitFor();assert.ok(await page.locator('#related-select').isVisible());
   assert.ok(await page.locator('#attach-related-argus').isDisabled());assert.equal(await page.locator('#related-select').inputValue(),'');
   const select=page.locator('#related-select'),choice=await select.locator('option').evaluateAll(o=>o.find(x=>x.label.includes('Jun 21'))?.value);assert.notEqual(choice,undefined);
   await select.selectOption(choice);assert.match(await page.locator('#related-kept').innerText(),/Jun 21/);await tap('#attach-related-argus');await load(3);await closed();
   const editions=await records();assert.equal(editions.find(r=>r.id===may).documents.length,1);assert.equal(editions.find(r=>r.id===june).documents.length,2);
   assert.match(await page.locator('.argus-target-card').first().innerText(),/1,333\.22/);
   await pick('#toolbar-add-report',options);await sheet.waitFor();await tap('#separate-related-argus');await load(4);await closed();assert.equal((await records()).length,3);
   mark('different Analyst editions stay separate; explicit selection attaches only to the chosen date and Open separately leaves both intact');
   await pick('#toolbar-add-report',source(sampleArgus('a6',{exchange:'LSE',date:'Jul 04, 2036'})));await load(5);assert.equal(await sheet.isVisible(),false);assert.equal((await records()).length,4);
   await page.setViewportSize({width:320,height:610});await pick('#toolbar-add-report',source(sampleArgus('options',{date:'Aug 01, 2036'})));await sheet.waitFor();
   assert.ok(await sheet.evaluate(el=>el.scrollWidth<=el.clientWidth+1 && el.getBoundingClientRect().width<=innerWidth));
   await tap('#cancel-related-argus');await closed();assert.equal((await records()).length,4);
   const other={ticker:'AEX',title:'Imaginary Transit'};
   await pick('#toolbar-add-report',source(sampleArgus('analyst',other)),source(sampleArgus('a6',{...other,exchange:'LSE'})));await load(6);
   assert.match(await page.locator('#argus-sources .source-page-gap').innerText(),/Analyst · NYSE; A6 Quant · LSE/);
   assert.deepEqual(await page.evaluate(()=>[localStorage.length,sessionStorage.length]),[0,0]);assert.deepEqual(errors,[]);assert.deepEqual(sent,[]);
   mark('a different exchange opens independently; the chooser fits 320px and no reports or session records leave the tab');
  }finally{await browser.close();}
 }
 console.log(passes+' session-intake scenarios passed.');
}finally{server.kill();}
