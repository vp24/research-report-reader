import {createSessionApi} from './session-api.js';
import {setupStartScreen} from './start-screen.js';
const beforeLeave=event=>{event.preventDefault();event.returnValue='';};
window.desktopApi=createSessionApi({onChange:count=>{
 window.removeEventListener('beforeunload',beforeLeave);
 if(count)window.addEventListener('beforeunload',beforeLeave);
 document.getElementById('clear-session').disabled=!count;
}});
let reader, comparisonRequested=false;
function prepareComparison() {
  if(comparisonRequested)return;
  comparisonRequested=true;
  let latest=null;
  const remember=e=>{latest=e.detail;}, forget=()=>{latest=null;};
  document.addEventListener('reader:report',remember);
  document.addEventListener('reader:reset',forget);
  import('./report-comparison.js').then(m=>m.installComparison(latest)).catch(()=>{comparisonRequested=false;}).finally(()=>{
    document.removeEventListener('reader:report',remember);
    document.removeEventListener('reader:reset',forget);
    latest=null;
  });
}
function loadReader() {
  prepareComparison();
  if(!reader)reader=import('./renderer.js').then(async module=>{await module.readerReady;return module;})
    .catch(error=>{reader=null;throw error;});
  return reader;
}
export function startIntake(files) { setupStartScreen(loadReader, files); }
// Optional shortcuts and comparisons must never hold up the file chooser.
import('./install-reader.js').then(m=>{
  m.setupInstall();
  document.querySelector('.start-share').hidden=false;
}).catch(()=>{});
// Navigating away ends the session, including a subsequent Back restoration.
window.addEventListener('pagehide',()=>{
 window.desktopApi.clearSession();
 document.dispatchEvent(new CustomEvent('reader:session-cleared'));
});
if('serviceWorker'in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});
const banner=document.getElementById('connection-banner');
const connection=()=>{banner.hidden=navigator.onLine;};
window.addEventListener('online',connection);window.addEventListener('offline',connection);connection();
