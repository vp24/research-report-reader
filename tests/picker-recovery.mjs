// Exercise the gesture that opens the chooser, not just setting files programmatically.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {spawn} from 'node:child_process';
import {chromium,webkit,devices} from 'playwright';
import {sampleArgus,sampleMorningstar} from './sample-pdf.mjs';
const server=spawn(process.execPath,['dev-server.mjs'],{env:{...process.env,PORT:'0'},stdio:['ignore','pipe','inherit']});
const fixture=(buffer,name='Report.pdf')=>({name,mimeType:'application/pdf',buffer});
try{
  const [out]=await once(server.stdout,'data'),url=String(out).match(/http:\/\/127\.0\.0\.1:\d+/)[0];
  for(const name of (process.env.READER_ENGINES||'chromium,webkit').split(',')){
    const engine=name==='chromium'?chromium:webkit;
    const browser=await engine.launch(name==='chromium'?{executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||undefined,args:['--disable-dev-shm-usage']}:{});
    const newPage=()=>browser.newPage({...devices[name==='chromium'?'Pixel 7':'iPhone 13'],serviceWorkers:'block'});
    const pass=s=>console.log('PASS',name,s);
    async function choose(page,selector,files){
      const opened=page.waitForEvent('filechooser',{timeout:8000});
      await page.locator(selector).tap();await (await opened).setFiles(files);
    }
    try{
      const p=await newPage();p.on('dialog',d=>d.accept());
      await p.goto(url);await p.locator('#start-files:enabled').waitFor();
      const geometry=await p.locator('#start-files').evaluate(el=>{
        const r=el.getBoundingClientRect(),s=getComputedStyle(el);
        return {opaque:Number(s.opacity),height:r.height,hit:document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===el};
      });
      assert.ok(geometry.opaque===1&&geometry.height>=44&&geometry.hit,JSON.stringify(geometry));
      await choose(p,'#drop-zone .start-touch-hint:visible',[]);
      assert.ok(await p.locator('#start-files').isEnabled());
      await choose(p,'#start-files',[]);
      await choose(p,'#start-file-limit',[fixture(sampleMorningstar())]);
      await p.locator('#report-view').waitFor();await p.waitForFunction(()=>document.getElementById('status-pill').textContent==='In this session');
      assert.equal(await p.evaluate(async()=>(await window.desktopApi.listReports()).length),1);
      pass('The native button, its title and the space beside it open a chooser; two cancels do not lock the next tap.');
      await p.reload();await p.locator('#start-guide summary').tap();await p.locator('#empty-open-argus').tap();
      await p.locator('#argus-import-dialog[open]').waitFor();
      assert.ok(await p.locator('dialog[open] input[type=file]:visible').count()===1);
      await choose(p,'#argus-add-files',[]);
      assert.equal(await p.locator('#argus-import-dialog').getAttribute('aria-busy'),'false');
      await choose(p,'#argus-add-files',[fixture(sampleArgus('analyst'))]);await p.locator('#argus-open-report:enabled').tap();await p.locator('#argus-report-view').waitFor();await p.close();
      pass('Cancel and reopen the native Argus chooser inside the modal, then read the selected report.');

      const slow=await newPage();
      await slow.route('**/reader/install-reader.js',r=>r.abort());
      await slow.route('**/reader/report-comparison.js',r=>r.abort());
      await slow.addInitScript(()=>{
        const read=File.prototype.arrayBuffer;let release;
        const gate=new Promise(r=>{release=r;});window.releaseRead=release;
        File.prototype.arrayBuffer=async function(){await gate;return read.call(this);};
        window.imports=0;document.addEventListener('reader:report',()=>window.imports++);
      });
      await slow.goto(url);
      await choose(slow,'#start-files',[fixture(sampleArgus('a6'),'Files-copy.pdf')]);
      await slow.locator('#start-progress').filter({hasText:/Reading Files-copy\.pdf from your device/}).waitFor();
      await slow.evaluate(()=>window.releaseRead());await slow.locator('#argus-report-view').waitFor();
      await slow.waitForFunction(()=>window.imports===1);await slow.close();
      pass('A slow file shows its filename, opens once, and works without the optional install or comparison modules.');

      const retry=await newPage();
      await retry.addInitScript(()=>{
        const read=File.prototype.arrayBuffer;let first=true;
        File.prototype.arrayBuffer=function(){if(first){first=false;return Promise.reject(new DOMException('File unavailable','NotReadableError'));}return read.call(this);};
      });
      await retry.goto(url);
      const same=fixture(sampleMorningstar(),'offline-copy.pdf');
      await choose(retry,'#start-files',[same]);
      await retry.locator('#operation-error').filter({hasText:'Save it to Files or Downloads'}).waitFor();
      await choose(retry,'#start-files',[same]);await retry.locator('#report-view').waitFor();await retry.close();
      pass('A device read error names the file and allows selecting the very same PDF again.');

      // Stub only the optional OS-dialog boundary; the returned file still uses the actual PDF parser.
      const alt=await newPage();
      await alt.addInitScript(bytes=>{
        let count=0;
        Object.defineProperty(window,'showOpenFilePicker',{configurable:true,value:async()=>{
          count++;
          if(count===1)throw new DOMException('Cancelled','AbortError');
          if(count===2)throw new DOMException('Blocked','SecurityError');
          return [{getFile:async()=>new File([new Uint8Array(bytes)],'second-route.pdf',{type:'application/pdf'})}];
        }});
      },Array.from(sampleMorningstar()));
      await alt.goto(url);await alt.locator('#picker-help summary').tap();
      await alt.locator('#system-picker').tap();assert.equal(await alt.locator('#picker-note').textContent(),'');
      await alt.locator('#system-picker').tap();await alt.locator('#picker-note').filter({hasText:'could not open another chooser'}).waitFor();
      assert.equal(await alt.locator('#picker-link').getAttribute('href'),url+'/');
      await alt.locator('#system-picker').tap();await alt.locator('#report-view').waitFor();await alt.close();
      pass('The alternate path handles cancellation, explains a denied chooser, and reads the selected file.');

      const fail=await newPage();
      await fail.route('**/reader/boot.js',r=>r.abort());await fail.goto(url);
      await fail.getByText(/didn’t finish loading/).waitFor();
      assert.ok(await fail.locator('#start-files').isHidden());assert.equal(await fail.locator('#startup-link').getAttribute('href'),url+'/');await fail.close();
      const raw=await newPage();await raw.goto(new URL('../public/index.html',import.meta.url).href);
      assert.match(await raw.locator('#start-unavailable').innerText(),/downloaded folder/);
      assert.ok(await raw.locator('#start-files').isHidden());assert.match(await raw.locator('#startup-link').getAttribute('href'),/^https:\/\//);await raw.close();
      pass('Missing startup code and a double-clicked deployment folder give a browser link instead of a dead picker.');

      const ret=await newPage();await ret.goto(url);await ret.locator('#empty-open-argus:enabled').waitFor({state:'attached'});
      await ret.evaluate(bytes=>{
        const i=document.querySelector('#start-files'),d=new DataTransfer();
        d.items.add(new File([new Uint8Array(bytes)],'return.pdf',{type:'application/pdf'}));i.files=d.files;
        window.dispatchEvent(new Event('focus'));window.dispatchEvent(new Event('focus'));
      },Array.from(sampleMorningstar()));
      await ret.locator('#report-view').waitFor();assert.equal(await ret.evaluate(async()=>(await window.desktopApi.listReports()).length),1);await ret.close();
      pass('Returning from Files with a selection but no change event recovers the PDF exactly once.');
    }finally{await browser.close();}
  }
}finally{server.kill();}
