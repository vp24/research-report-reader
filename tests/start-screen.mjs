// Exercise the handoff from a native picker into a lazily loaded reader. Fixtures are invented.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {chromium,webkit,devices} from 'playwright';
import {sampleMorningstar,sampleArgus} from './sample-pdf.mjs';

const server=spawn(process.execPath,['dev-server.mjs'],{env:{...process.env,PORT:'0'},stdio:['ignore','pipe','inherit']});
const pdf=buffer=>({name:'report.pdf',mimeType:'application/pdf',buffer});
const gates=[];
function gate(){let resolve;const promise=new Promise(r=>resolve=r);gates.push(resolve);return {resolve,promise};}
try {
  const [out]=await once(server.stdout,'data'),origin=String(out).match(/http:\/\/127\.0\.0\.1:\d+/)[0];
  for(const name of (process.env.READER_ENGINES||'chromium,webkit').split(',')){
    const engine=name==='chromium'?chromium:webkit;
    const browser=await engine.launch(name==='chromium'?{executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||undefined,args:['--disable-dev-shm-usage']}:{});
    const mark=s=>console.log('PASS',name,s);
    try{
      const p=await browser.newPage({...devices[name==='chromium'?'Pixel 7':'iPhone 13'],serviceWorkers:'block',reducedMotion:'reduce'});
      const loaded=[],errors=[];p.on('request',r=>loaded.push(new URL(r.url()).pathname));p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
      await p.goto(origin);await p.locator('#welcome-install').waitFor();
      for(const [width,height] of [[320,568],[390,844],[768,1024],[1366,768],[844,390]]){
        await p.setViewportSize({width,height});
        const box=await p.getByLabel('Choose PDF files',{exact:true}).boundingBox();
        assert.ok(box&&box.y>=0&&box.y+box.height<=height&&box.height>=44,`${width}×${height}: picker ${JSON.stringify(box)}`);
        assert.ok(await p.locator('html,#workspace').evaluateAll(els=>els.every(e=>e.scrollWidth<=e.clientWidth+1)));
        assert.equal(await p.locator('#library-sidebar,.top-bar').filter({visible:true}).count(),0);
        assert.equal(await p.getByRole('heading',{level:1}).count(),1);
      }
      await p.setViewportSize({width:390,height:844});
      await p.locator('#start-guide summary').tap();assert.match(await p.locator('#start-guide').innerText(),/one Argus PDF.*opens on its own.*combine Analyst, A6 and Options/i);
      await p.locator('#start-files').setInputFiles({name:'notes.txt',mimeType:'text/plain',buffer:Buffer.from('notes')});
      const err=p.locator('#start-error-slot [role=alert]');await err.waitFor();assert.match(await err.innerText(),/Choose a PDF/);
      await p.locator('#dismiss-error').tap();assert.equal(await p.evaluate(()=>document.activeElement.id),'start-files');
      assert.ok(!loaded.some(url=>/\/(renderer|parser|pdf\.min|pdf\.worker\.min)\.(js|mjs)$/.test(url)));
      mark('The opener fits short, narrow and wide screens; the guide and a wrong-file retry work before any PDF engine is requested.');

      await p.locator('#empty-open-argus').tap();await p.getByRole('button',{name:'Close Argus import'}).tap();
      assert.ok(await p.locator('#start-guide').evaluate(e=>e.open));assert.equal(await p.evaluate(()=>document.activeElement.id),'empty-open-argus');
      await p.locator('#empty-open-argus').tap();const event=p.waitForEvent('filechooser');await p.locator('#argus-add-files').tap();await (await event).setFiles(pdf(sampleArgus('analyst')));
      await p.locator('#argus-open-report:enabled').waitFor();
      assert.equal(await p.locator('#argus-import-slots .argus-import-slot').count(),1);
      assert.equal(await p.locator('#argus-import-status').innerText(),'1 PDF ready to open');
      await p.locator('#argus-open-report').tap();await p.locator('#argus-import-dialog').waitFor({state:'hidden'});
      await p.waitForFunction(()=>document.activeElement.id==='workspace-title');
      await p.getByRole('button',{name:'Show reports'}).tap();await p.getByRole('button',{name:'Clear session'}).tap();
      await p.locator('#start-files').waitFor();assert.ok(await p.locator('#library-sidebar').isHidden());assert.ok(await p.locator('.top-bar').isHidden());
      assert.equal(await p.evaluate(()=>document.activeElement.id),'start-files');
      assert.equal(await p.locator('#start-guide').evaluate(e=>e.open),false);
      mark('The staged Argus importer returns focus on cancel, opens the selected report, and clearing it restores the clean start.');
      assert.deepEqual(errors,[]);await p.close();

      // Simulate a phone choosing a file even before the small bootstrap arrives;
      // do not let a fast developer network mask a lost first selection.
      const cold=await browser.newPage({...devices[name==='chromium'?'Pixel 7':'iPhone 13'],serviceWorkers:'block'});
      const boot=gate(),reader=gate();
      await cold.route('**/reader/boot.js',async route=>{await boot.promise;await route.continue();});
      await cold.route('**/reader/renderer.js',async route=>{await reader.promise;await route.continue();});
      await cold.goto(origin,{waitUntil:'commit'});const picker=cold.waitForEvent('filechooser');await cold.locator('#quick-open-pdf').tap();
      await (await picker).setFiles(pdf(sampleMorningstar()));boot.resolve();
      await cold.getByRole('status').filter({hasText:'Opening PDF reader'}).waitFor();assert.ok(await cold.locator('#start-files').isDisabled());
      reader.resolve();await cold.locator('#report-view').waitFor();await cold.waitForFunction(()=>document.querySelector('#status-pill').textContent==='In this session');
      assert.equal(await cold.evaluate(async()=>(await window.desktopApi.listReports()).length),1);
      assert.equal(await cold.evaluate(()=>document.activeElement.id),'workspace-title');
      assert.equal(await cold.locator('#priority-grid table').first().locator('td[data-evidence]').first().getAttribute('data-source-page'),'2');
      mark('A PDF chosen before JavaScript arrives opens exactly once; progress is inline and the first financial figure links to its page.');
      await cold.close();

      if(name==='chromium'){
        const desktop=await browser.newPage({viewport:{width:1366,height:768},serviceWorkers:'block'});
        await desktop.goto(origin);await desktop.locator('#welcome-install').waitFor();
        // The keyboard opens the real system picker; cancel does not start a session.
        const next=desktop.waitForEvent('filechooser');await desktop.locator('#start-files').press('Space');await (await next).setFiles([]);
        assert.equal(await desktop.evaluate(async()=>(await window.desktopApi.listReports()).length),0);
        const t=await desktop.evaluateHandle(()=>{const d=new DataTransfer();d.setData('text/plain','sample');return d;});
        await desktop.locator('#drop-zone').dispatchEvent('dragenter',{dataTransfer:t});assert.equal(await desktop.locator('[data-drag]').count(),0);
        const files=await desktop.evaluateHandle(bytes=>{const d=new DataTransfer();d.items.add(new File([new Uint8Array(bytes)],'Dropped.pdf',{type:'application/pdf'}));return d;},Array.from(sampleMorningstar()));
        await desktop.locator('#drop-zone').dispatchEvent('dragenter',{dataTransfer:files});assert.ok(await desktop.locator('#drop-zone[data-drag]').isVisible());
        await desktop.locator('#drop-zone').dispatchEvent('drop',{dataTransfer:files});await desktop.locator('#report-view').waitFor();assert.ok(await desktop.locator('#library-sidebar').isVisible());
        await desktop.waitForFunction(()=>document.querySelector('#status-pill').textContent==='In this session');
        assert.equal(await desktop.evaluate(async()=>(await window.desktopApi.listReports()).length),1);
        mark('Desktop keyboard selection and actual PDF drops work; dragging text leaves the workspace unchanged.');
      }
    }finally{for(const fn of gates.splice(0))fn();await browser.close();}
  }
}finally{server.kill();}
