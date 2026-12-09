// Exercise the new reading direction using original, invented PDFs on both browser engines.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {chromium,webkit,devices} from 'playwright';
import {sampleMorningstar,continuedMorningstar,chartExample,sampleYears,historyExample} from './sample-pdf.mjs';
const server=spawn(process.execPath,['dev-server.mjs'],{env:{...process.env,PORT:'0'},stdio:['ignore','pipe','inherit']});
let checks=0;
try{
 const [ready]=await once(server.stdout,'data'),url=String(ready).match(/http:\/\/127\.0\.0\.1:\d+/)[0];
 for(const engine of (process.env.READER_ENGINES||'chromium,webkit').split(',')){
  const android=engine==='chromium',browser=await (android?chromium:webkit).launch(android?{executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||undefined,args:['--disable-dev-shm-usage']}:{});
  try{
   const page=await browser.newPage({...devices[android?'Pixel 7':'iPhone 13'],reducedMotion:'reduce'}),errors=[],sent=[];
   page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
   page.on('request',r=>{if(!['GET','HEAD'].includes(r.method())||(!r.url().startsWith(url+'/')&&!/^(data|blob):/.test(r.url())))sent.push(r.method());});
   await page.goto(url);await page.evaluate(()=>{window.reportOpens=0;document.addEventListener('reader:report',()=>window.reportOpens++);});
   const p=page.locator('#period-reader'),list=p.locator('.period-list'),choice=p.locator('select');
   const values=()=>p.locator('.period-value').allTextContents(),labels=()=>p.locator('.series-period strong').allTextContents();
   const selected=()=>choice.locator('option:checked').innerText();
   async function read(id,bytes,n){const fc=page.waitForEvent('filechooser');await page.locator(id).tap();await(await fc).setFiles((Array.isArray(bytes)?bytes:[bytes]).map((buffer,i)=>({name:'test-'+i+'.pdf',buffer,mimeType:'application/pdf'})));await page.waitForFunction(n=>window.reportOpens===n&&!document.querySelector('#open-pdf').disabled,n);}
   async function closed(){await page.waitForFunction(()=>!document.querySelector('#period-reader').open&&!document.querySelector('#period-choice').options.length&&!history.state?.readerPanel);}
   async function back(id){await page.goBack({waitUntil:'commit'});await page.locator(id).waitFor({state:'hidden'});}
   const tapYear=(table,printed)=>page.locator(table+' th[data-printed-period="'+printed+'"] button').first().tap();
   const mark=m=>{console.log('PASS',engine,m);checks++;};
   const noOverflow=async()=>{for(const loc of [p,list,page.locator('html')])assert.ok(await loc.evaluate(e=>e.scrollWidth<=e.clientWidth+1));};
   await read('#quick-open-pdf',sampleMorningstar(),1);
   await page.locator('#mobile-forecast-jump').tap();
   const filter=page.locator('#priority-grid .year-focus-control select');
   await filter.selectOption('2037');await tapYear('#priority-grid','2037');await p.waitFor();
   assert.equal(await selected(),'FY 2037');assert.deepEqual(await labels(),['Revenue','Net income']);assert.deepEqual(await values(),['(1.25)','(0.25)']);
   assert.deepEqual(await choice.locator('option').allTextContents(),sampleYears.map(y=>'FY '+y));assert.match(await p.locator('.reading-company').innerText(),/Example Instruments/i);assert.match(await p.locator('#period-reader-context').innerText(),/Morningstar/);assert.match(await list.innerText(),/Model 6 May 2036/);assert.doesNotMatch(await p.innerText(),/\b(?:false|undefined|null)\b/);assert.match(await list.innerText(),/Forecast · EUR billions/i);
   await choice.selectOption({label:'FY 2036'});assert.deepEqual(await values(),['0','0.79']);assert.match(await list.innerText(),/Actual/);
   await choice.selectOption({label:'FY 2038'});assert.deepEqual(await values(),['N/A','--']);await noOverflow();
   mark('one period brings the requested metrics, units and type together; parentheses, zero and missing markers survive; all source years stay reachable');
   await choice.selectOption({label:'FY 2040'});await p.locator('.period-line').first().tap();await page.waitForFunction(()=>document.querySelector('#source-viewer').dataset.renderedPage==='2');
   assert.match(await page.locator('.source-evidence').innerText(),/17\.80/);assert.match(await page.locator('.source-evidence').innerText(),/Source table\s+Financials/i);await back('#source-viewer');assert.equal(await selected(),'FY 2040');
   await back('#period-reader');await closed();assert.equal(await filter.inputValue(),'2037');assert.ok(await page.locator('#priority-grid th[data-printed-period="2037"] button').first().evaluate(b=>document.activeElement===b));
   assert.equal(await p.locator('option,.period-line').count(),0);mark('PDF Back restores the selected period; the next Back restores the underlying year filter and heading focus');
   await read('#toolbar-add-report',continuedMorningstar({overlap:true}),2);
   await tapYear('#priority-grid .revision-table','2037');assert.deepEqual(await p.locator('.period-group').filter({hasText:'Forecast revisions'}).locator('.period-value').allTextContents(),['20.80','--']);
   assert.match(await list.innerText(),/Previous forecast.*9 Feb 2036/);assert.match(await list.innerText(),/Current forecast.*6 May 2036/);
   await p.locator('.period-group').filter({hasText:'Forecast revisions'}).locator('.period-line').last().tap();
   await page.waitForFunction(()=>document.querySelector('#source-viewer').dataset.renderedPage==='5');await page.locator('#source-close').tap();
   await choice.selectOption({label:'FY 2035'});
   const duplicates=p.locator('.period-line').filter({has:page.locator('.series-period strong',{hasText:/^Revenue$/})});
   assert.deepEqual(await duplicates.locator('.period-value').allTextContents(),['12.30','(0.40)']);assert.match(await duplicates.first().innerText(),/conflict/i);
   await duplicates.last().tap();await page.waitForFunction(()=>document.querySelector('#source-viewer').dataset.renderedPage==='3');await page.locator('#source-close').tap();
   await p.locator('.period-close').tap();await closed();mark('current and previous revisions and conflicting printed editions stay separately dated and open their own source pages');
   await read('#toolbar-add-report',chartExample({marked:false,collision:true}),3);
   await page.locator('#argus-report-view .phone-jump').tap();await tapYear('#argus-forecasts','2041 Q2');assert.equal(await selected(),'2041 Q2');
   assert.deepEqual(await values(),['Not captured']);assert.match(await list.innerText(),/Quarterly forecasts/i);assert.doesNotMatch(await list.innerText(),/Annual forecasts/i);
   await choice.selectOption({label:'2041 Q3'});assert.deepEqual(await values(),['Review']);assert.match(await list.innerText(),/Period not specified/i);
   await p.locator('.period-line').tap();await page.waitForFunction(()=>document.querySelector('#source-viewer').dataset.sourceType==='argus-analyst'&&document.querySelector('#source-viewer').dataset.renderedPage==='1');
   await page.locator('#source-close').tap();await choice.selectOption({label:'FY 2041'});assert.deepEqual(await values(),['120.50']);assert.match(await list.innerText(),/Annual forecasts/i);assert.doesNotMatch(await list.innerText(),/Quarterly forecasts/i);
   await choice.selectOption({label:'2042 Q2'});assert.deepEqual(await values(),['0']);await choice.selectOption({label:'2042 Q3'});assert.deepEqual(await values(),['N/A']);
   mark('Argus keeps printed annual figures separate from individual quarters; absent, ambiguous and unknown period types stay explicit');
   await page.setViewportSize({width:320,height:640});await noOverflow();assert.ok((await choice.boundingBox()).height>=44);assert.ok((await p.locator('.period-line').first().boundingBox()).height>=44);
   await page.setViewportSize({width:740,height:340});await noOverflow();await p.locator('.period-line').tap();await page.locator('#source-viewer').waitFor();await page.locator('#source-close').tap();
   await p.locator('.period-close').tap();await closed();
   await page.setViewportSize({width:390,height:844});await read('#toolbar-add-report',[historyExample('analyst'),historyExample('a6')],4);
   const histories=page.locator('#argus-report-view .argus-history');
   const historical=histories.locator('.argus-table-details');assert.equal(await historical.count(),2);
   for(const [i,provider,value,date] of [[0,'argus-analyst','0.12','Nov 02, 2042'],[1,'argus-a6','0.42','Nov 09, 2042']]){
     const years=histories.nth(i).locator('.argus-history-years button');
     assert.deepEqual(await years.allTextContents(),['2040','2041','2042']);
     await years.nth(1).tap();await p.waitFor();
     assert.equal(await selected(),'FY 2041');assert.deepEqual(await values(),[value,'0.00']);
     assert.ok((await p.locator('#period-reader-context').innerText()).includes(date));
     await p.locator('.period-close').tap();await closed();
     const box=historical.nth(i);if(!await box.evaluate(d=>d.open))await box.locator('summary').tap();
     await box.locator('th[data-printed-period="2041"] button').tap();
     assert.equal(await p.locator('.period-group').count(),1);assert.deepEqual(await values(),[value,'0.00']);
     assert.match(await list.innerText(),/adjusted/i);assert.ok((await p.locator('#period-reader-context').innerText()).includes(date));
     await p.locator('.period-line').first().tap();await page.waitForFunction(t=>document.querySelector('#source-viewer').dataset.sourceType===t&&document.querySelector('#source-viewer').dataset.renderedPage==='1',provider);
     const evidence=await page.locator('.source-evidence').innerText();assert.match(evidence,/Growth Analysis/i);assert.ok(evidence.includes(value)&&evidence.includes(date));
     await page.locator('#source-close').tap();await p.locator('.period-close').tap();await closed();
   }
   mark('identical history labels open only the chosen Analyst or A6 table, with its own printed date, dividend, accounting basis and PDF');
   await page.reload();await page.locator('#quick-open-pdf').waitFor();assert.equal(await p.locator('option,.period-line').count(),0);
   assert.deepEqual(await page.evaluate(async()=>[(await window.desktopApi.listReports()).length,localStorage.length,sessionStorage.length]),[0,0,0]);assert.deepEqual(sent,[]);assert.deepEqual(errors,[]);
   mark('small and landscape phone layouts fit, evidence stays tappable, and neither browsing periods nor refreshing sends or persists report data');
  }finally{await browser.close();}
 }
 console.log(checks+' period-reading scenarios passed.');
}finally{server.kill();}
