import {createSessionApi} from './session-api.js';
import {setupStartScreen} from './start-screen.js';
import {setupInstall} from './install-reader.js';
const beforeLeave=event=>{event.preventDefault();event.returnValue='';};
window.desktopApi=createSessionApi({onChange:count=>{
 window.removeEventListener('beforeunload',beforeLeave);
 if(count)window.addEventListener('beforeunload',beforeLeave);
 document.getElementById('clear-session').disabled=!count;
}});
setupInstall();
let reader;
function loadReader() {
  if(!reader)reader=(async()=>{
    const [module,{installComparison}]=await Promise.all([import('./renderer.js'),import('./report-comparison.js')]);
    await module.readerReady;
    installComparison();
    return module;
  })().catch(error=>{reader=null;throw error;});
  return reader;
}
setupStartScreen(loadReader);
// Navigating away ends the session, including a subsequent Back restoration.
window.addEventListener('pagehide',()=>{
 window.desktopApi.clearSession();
 document.dispatchEvent(new CustomEvent('reader:session-cleared'));
});
if('serviceWorker'in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});
const banner=document.getElementById('connection-banner');
const connection=()=>{banner.hidden=navigator.onLine;};
window.addEventListener('online',connection);window.addEventListener('offline',connection);connection();
