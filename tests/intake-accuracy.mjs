// Only generated, invented PDFs enter the browser; these run against localhost.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {chromium,webkit,devices} from 'playwright';
import {sampleArgus,sampleMorningstar,alignmentExample} from './sample-pdf.mjs';
const server=spawn(process.execPath,['dev-server.mjs'],{env:{...process.env,PORT:'0'},stdio:['ignore','pipe','inherit']});
const file=(name,buffer)=>({name,buffer,mimeType:'application/pdf'});
async function choose(p,sel,files){const next=p.waitForEvent('filechooser',{timeout:8000});await p.locator(sel).tap();await(await next).setFiles(files);}
async function fileEvent(p,sel,source,native=false){
 return p.locator(sel).evaluate((el,{name,bytes,native})=>{
   const d=new DataTransfer();d.items.add(new File([new Uint8Array(bytes)],name,{type:'application/pdf'}));
   if(native){el.files=d.files;window.dispatchEvent(new Event('focus'));window.dispatchEvent(new Event('focus'));return true;}
   return ['dragover','drop'].every(kind=>{
     const e=new Event(kind,{bubbles:true,cancelable:true});Object.defineProperty(e,'dataTransfer',{value:d});el.dispatchEvent(e);return e.defaultPrevented;
   });
 },{name:source.name,bytes:Array.from(source.buffer),native});
}
try {
 const origin=String((await once(server.stdout,'data'))[0]).match(/http:\/\/127\.0\.0\.1:\d+/)[0];
 for(const engine of (process.env.READER_ENGINES||'chromium,webkit').split(',')){
  const android=engine==='chromium',browser=await(android?chromium:webkit).launch(android?{executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||undefined,args:['--disable-dev-shm-usage']}:{});
  const phone=()=>browser.newPage({...devices[android?'Pixel 7':'iPhone 13'],serviceWorkers:'block',reducedMotion:'reduce'});
  const snapshot=p=>p.evaluate(async()=>(await window.desktopApi.listReports()).map(r=>r.fileName));
  const ready=(p,n)=>p.waitForFunction(n=>window.seen===n && !document.getElementById('open-pdf').disabled,n);
  const instrument=p=>p.addInitScript(()=>{window.seen=0;document.addEventListener('reader:report',()=>window.seen++);});
  const ms=file('statement.pdf',sampleMorningstar()),argus=file('forecast.pdf',sampleArgus('a6')),damaged=file('editions.pdf',alignmentExample());
  try{
   for(const sequence of ['drop','choose then drop','drop then choose','leave']){
    const p=await phone();let release;const gate=new Promise(r=>{release=r;});await instrument(p);
    try{
     await p.route('**/reader/boot.js',async r=>{await gate;await r.continue();});
     await p.goto(origin,{waitUntil:'commit'});await p.locator('#start-files:enabled').waitFor();
     if(sequence==='choose then drop')await choose(p,'#quick-open-pdf',[ms]);
     assert.ok(await fileEvent(p,'#drop-zone',argus));
     if(sequence==='drop then choose')await choose(p,'#quick-open-pdf',[ms]);
     const expected=sequence==='drop then choose'?ms:argus;
     assert.ok((await p.locator('#start-progress').textContent()).includes(expected.name));
     if(sequence==='leave')await p.evaluate(()=>window.dispatchEvent(new Event('pagehide')));
     release();await p.locator('#empty-open-argus:enabled').waitFor({state:'attached'});
     if(sequence==='leave'){assert.deepEqual(await snapshot(p),[]);assert.equal(await p.locator('#start-progress').textContent(),'');}
     else {await ready(p,1);assert.deepEqual(await snapshot(p),[expected.name]);}
    }finally{release();await p.close();}
   }
   console.log('PASS',engine,'Early drop, latest choice in either order, and leaving before boot.');
   const p=await phone(),outbound=[];p.on('request',r=>{if(!['GET','HEAD'].includes(r.method())||(!r.url().startsWith(origin+'/')&&!r.url().startsWith('blob:')&&!r.url().startsWith('data:')))outbound.push(r.method());});
   await instrument(p);await p.goto(origin);await choose(p,'#quick-open-pdf',[ms]);await ready(p,1);
   await p.getByRole('button',{name:'Show reports'}).tap();
   await choose(p,'#sidebar-open-morningstar',[]);assert.ok(await p.locator('#open-pdf').isEnabled());
   await p.locator('#open-pdf').tap();await p.locator('#provider-dialog[open]').waitFor();
   await choose(p,'#choose-morningstar',[]);assert.ok(await p.locator('#provider-dialog').isVisible());
   await choose(p,'#choose-morningstar',[damaged]);await ready(p,2);assert.ok(await p.locator('#provider-dialog').isHidden());
   const period=p.locator('#period-reader');
   await p.locator('#mobile-forecast-jump').tap();
   await p.locator('#priority-grid th[data-printed-period="2038"] button').first().tap();await period.waitFor();
   const displayed=await period.locator('.period-value').allTextContents();assert.ok(displayed.includes('(4.50)') && displayed.includes('Review') && displayed.includes('0'),JSON.stringify(displayed));
   await period.locator('.period-line').filter({hasText:'Review'}).tap();
   await p.waitForFunction(()=>document.querySelector('#source-viewer').dataset.renderedPage==='3');assert.match(await p.locator('.source-evidence').innerText(),/Could not match/);
   await p.locator('#source-close').tap();await period.getByRole('button',{name:'Close',exact:true}).tap();
   assert.ok(await fileEvent(p,'#pdf-file',argus,true));await ready(p,3);assert.equal((await snapshot(p)).length,3);
   assert.deepEqual(outbound,[]);await p.close();
   console.log('PASS',engine,'Cancel/reopen the provider chooser, read unaffected figures and trace a reviewed revision on a phone, then add another PDF even without a change event.');
  }finally{await browser.close();}
 }
}finally{server.kill();}
