// Private opt-in. Test the actual period sheet against source-linked tables and
// independently transcribed cells. Only aggregate counts leave this script.
import assert from 'node:assert/strict';
import {readFile,realpath} from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {chromium} from 'playwright';
assert.ok(process.env.READER_HANDOFF,'Set READER_HANDOFF to the private corpus root.');
const root=await realpath(process.env.READER_HANDOFF),json=async name=>JSON.parse(await readFile(path.join(root,name),'utf8'));
const {companies}=await json('corpus-manifest.json'),{tables:gold}=await json('table-goldens.json');
const server=spawn(process.execPath,['dev-server.mjs'],{env:{...process.env,PORT:'0'},stdio:['ignore','pipe','inherit']});let browser;
try{
 const [ready]=await once(server.stdout,'data');const url=String(ready).match(/http:\/\/127\.0\.0\.1:\d+/)[0];
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||undefined,args:['--disable-dev-shm-usage']});
 const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:'reduce'});page.on('dialog',d=>d.accept());
 let reports=0,withSheets=0,periods=0,cells=0,independent=0;const seen=new Set();
 for(const {ticker,files} of companies)for(const [type,file] of Object.entries(files)){
   const original=await realpath(path.resolve(root,file));assert.ok(original.startsWith(root+path.sep));
   await page.goto(url);const fc=page.waitForEvent('filechooser');await page.locator('#quick-open-pdf').tap();await(await fc).setFiles(original);
   await page.waitForFunction(()=>document.querySelector('#status-pill').textContent==='In this session'&&!document.querySelector('#open-pdf').disabled);
   // Use the original table header and source cell, independent of sheet indexing.
   const results=await page.evaluate(()=>{
     const pick=s=>document.querySelector(s),detail=pick('#period-reader'),choice=pick('#period-choice');
     const scopes=['#priority-grid','#argus-forecasts'].map(sel=>[...document.querySelectorAll(sel+' table[data-series-group]')]);
     for(const table of document.querySelectorAll('#argus-source-data table[data-series-group]'))scopes.push([table]);
     const output=[];let sheetCount=0;
     for(const tables of scopes){
       const encountered=new Map();
       for(const t of tables)for(const h of t.tHead.rows[0].cells){
         const button=h.querySelector('.period-name-link');if(!button)continue;
         const year=h.dataset.fiscalYear,printed=h.dataset.printedPeriod,annual=printed.toUpperCase().replace(/\s+/g,'').replace(/^FY/,'')===year;
         const target=annual?'FY '+year:printed.includes(year)?printed:'FY '+year+' · '+printed;if(!encountered.has(target))encountered.set(target,{button,year,printed,annual});
       }
       if(!encountered.size)continue;
       encountered.values().next().value.button.click();
       if(!detail.open)throw Error('Period heading did not open.');
       const opts=[...choice.options];if(opts.length!==encountered.size)throw Error('Source periods missing or duplicated.');
       for(const [caption,{year,printed,annual}] of encountered){
         const option=opts.find(o=>o.label===caption);if(!option)throw Error('Missing period: '+caption);
         choice.value=option.value;choice.dispatchEvent(new Event('change'));sheetCount++;
         const rows=[];
         for(const t of tables){
           const cols=[];let first=1;
           for(const h of [...t.tHead.rows[0].cells].slice(1)){
             const label=h.dataset.printedPeriod,yr=h.dataset.fiscalYear,n=h.colSpan||1;
             if(h.querySelector('.period-name-link') && yr===year && (annual?label.toUpperCase().replace(/\s+/g,'').replace(/^FY/,'')===year:label===printed))
               for(let col=first;col<first+n;col++)cols.push(col);
             first+=n;
           }
           for(const r of t.tBodies[0].rows)for(const col of cols){
             const td=r.cells[col],p=JSON.parse(td.dataset.evidence||'{}'),v=td.childNodes[0]?.textContent.trim();
             const sourceValue=v==='·'?'Not in source row':v==='Review'||v==='Not captured'?v:p.raw!=null?String(p.raw):v;
             rows.push({name:r.dataset.seriesLabel,section:t.dataset.seriesGroup,value:sourceValue,page:td.dataset.sourcePage,metric:p.metric,period:p.period,raw:p.raw,tableId:p.tableId,prior:p.variant==='prior',date:p.modelDate,source:t.dataset.seriesSource,asOf:t.dataset.seriesReportDate});
           }
         }
         const visible=[...detail.querySelectorAll('.period-line')];
         if(rows.length!==visible.length)throw Error('Period row count differs: '+caption);
         rows.forEach((r,i)=>{
           const line=visible[i],section=line.closest('section'),quoted=line.querySelector('.period-value').textContent,groupTitle=section.querySelector('.period-group-title').textContent;
           const provenance=(detail.querySelector('#period-reader-context').textContent||'')+' '+groupTitle;
           if(/\b(?:false|undefined|null)\b/i.test(line.textContent))throw Error('Unexpected metadata placeholder.');
           if(line.querySelector('.series-period strong').textContent!==r.name || quoted!==r.value || section.querySelector('h3').textContent!==r.section || (r.source&&!provenance.includes(r.source)) || (r.asOf&&!provenance.includes(r.asOf)))throw Error('A rendered period row differs: '+caption+' / '+r.name);
           if(Boolean(r.page)!==(line.tagName==='BUTTON') || (r.page&&!line.querySelector('.series-value small').textContent.includes('PDF p. '+r.page+' ›')))throw Error('Incorrect source page');
           if(r.prior && (!line.textContent.includes('Previous forecast') || (r.date&&!line.textContent.includes(r.date)&&!groupTitle.includes(r.date))))throw Error('Missing prior edition label/date');
           output.push([r.tableId,r.page,r.metric,r.period,quoted]);
         });
       }
       detail.querySelector('.period-close').click();
     }
     return {output,sheetCount};
   });
   if(results.sheetCount)withSheets++;
   const norm=s=>String(s??'').toLowerCase().replace(/\s+/g,' ').trim();
   const lookup=new Map();
   for(const t of gold.filter(g=>g.type===type&&g.ticker===ticker))for(const r of t.rows)for(const [i,c] of t.columns.entries()){
     const k=[t.table,t.page,norm(r.metric),norm(c)].join('|');if(!lookup.has(k))lookup.set(k,new Set());lookup.get(k).add(String(r.values[i]));
   }
   for(const [id,pg,m,c,val] of results.output){const k=[id,pg,norm(m),norm(c)].join('|'),expected=lookup.get(k);
     if(expected?.size===1){assert.ok(expected.has(val),ticker+' '+type+': '+k);const matchId=[ticker,type,k].join('|');if(!seen.has(matchId)){seen.add(matchId);independent++;}}
   }
   reports++;cells+=results.output.length;periods+=results.sheetCount;
 }
 assert.ok(withSheets>0&&independent>0);console.log(JSON.stringify({reports,withSheets,periods,cells,independentlyMatchedCells:independent}));
}finally{await browser?.close();server.kill();}
