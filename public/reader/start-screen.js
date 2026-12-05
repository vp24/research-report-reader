export async function readLocalPdf(file) {
  try {
    const data=typeof file.arrayBuffer==='function' ? await file.arrayBuffer() : await new Promise((resolve,reject)=>{
      const reader=new FileReader();
      reader.onload=()=>resolve(reader.result);reader.onerror=reader.onabort=reject;
      reader.readAsArrayBuffer(file);
    });
    return {name:file.name,bytes:new Uint8Array(data)};
  } catch {
    throw new Error('Could not read '+file.name+'. Save it to Files or Downloads, then choose it again.');
  }
}

export function fileSelectionProblem(files) {
  if(files.some(f=>(f.type||/\.[^./]+$/.test(f.name||'')) && f.type!=='application/pdf' && !/\.pdf$/i.test(f.name||'')))return 'Choose a PDF report from Files or Downloads.';
  if(files.length>3)return 'Choose one Morningstar PDF or up to three Argus PDFs for one company.';
  if(files.some(f=>f.size>60*1024*1024))return 'Each PDF must be 60 MB or smaller. Choose a smaller file.';
  return '';
}

// The file picker is a native control. Keep its selection even if the reader
// modules have not arrived yet; no PDF bytes are sent with those requests.
export function setupStartScreen(loadReader) {
  const byId=id=>document.getElementById(id);
  const input=byId('start-files'), guide=byId('empty-open-argus'), zone=byId('drop-zone');
  const progress=byId('start-progress'), error=byId('operation-error');
  const atStart=()=>!byId('empty-state').hidden;
  const help=byId('picker-help'), alternate=byId('system-picker'), note=byId('picker-note');
  let active=false, generation=0, depth=0;
  const label=files=>files.length===1 ? files[0].name : files.length+' PDFs';
  function showIssue(message){error.querySelector('span').textContent=message;error.hidden=false;}
  guide.disabled=false;
  // Keep a second, user-initiated route on browsers with a separate OS picker.
  alternate.hidden=typeof window.showOpenFilePicker!=='function'||!window.isSecureContext;
  alternate.addEventListener('click',async()=>{
    const epoch=generation;
    note.textContent='';
    try{
      const handles=await window.showOpenFilePicker({multiple:true,types:[{description:'PDF reports',accept:{'application/pdf':['.pdf']}}]});
      const files=await Promise.all(handles.map(handle=>handle.getFile()));
      if(epoch===generation&&files.length)await start(files);
    }catch(e){if(epoch===generation&&e?.name!=='AbortError')note.textContent='This browser could not open another chooser. Open the reader in your browser using the link above.';}
  });
  function resetDrag(){depth=0;delete zone.dataset.drag;}
  function busy(value){
    active=value;input.disabled=value;guide.disabled=value;alternate.disabled=value;
    zone.setAttribute('aria-busy',String(value));
    if(!value)progress.textContent='';
  }
  async function start(files) {
    if(active||!atStart())return;
    const epoch=generation;
    error.hidden=true;
    const issue=files&&fileSelectionProblem(files);
    if(issue){showIssue(issue);return;}
    busy(true);help.open=false;note.textContent='';
    progress.textContent=files?'Opening PDF reader · '+label(files):'Opening Argus importer…';
    const slow=setTimeout(()=>{
      if(epoch===generation&&atStart()&&active){help.open=true;note.textContent='If the PDF is stored in the cloud, download it to Files or Downloads first. You can also reopen the reader in a new tab.';}
    },15000);
    try {
      const reader=await loadReader();
      if(epoch!==generation||!atStart())return;
      // Restore the launch control before the dialog records keyboard focus.
      if(!files){busy(false);guide.focus({preventScroll:true});reader.openStartArgus();return;}
      const opened=await reader.openStartFiles(files);
      if(epoch===generation&&opened!==true&&atStart()&&error.hidden)showIssue('The PDF did not open. Choose it again from Files or Downloads.');
    } catch {
      if(epoch!==generation)return;
      error.querySelector('span').textContent='The reader could not start. Check your connection, refresh this tab, and choose the PDF again.';
      error.hidden=false;
    } finally {
      clearTimeout(slow);
      if(epoch===generation){
        busy(false);
        if(files&&atStart()&&document.activeElement===document.body&&!document.querySelector('dialog[open]'))input.focus({preventScroll:true});
      }
    }
  }
  function selection(){
    if(active||!atStart())return;
    const files=Array.from(input.files||[]);
    if(!files.length)return;
    input.value=''; // Consume once even when the picker emits both input and change.
    void start(files);
  }
  input.addEventListener('input',selection);
  input.addEventListener('change',selection);
  window.addEventListener('focus',selection);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)selection();});
  // A slow first visit can leave a selection made before this module ran.
  if(input.files?.length)selection();
  guide.addEventListener('click',()=>start(null));
  byId('dismiss-error').addEventListener('click',()=>{
    error.hidden=true;
    if(atStart())input.focus({preventScroll:true});
  });
  const homeFileDrag=e=>atStart()&&!document.querySelector('dialog[open]')&&
    Array.from(e.dataTransfer?.types||[]).includes('Files');
  document.addEventListener('dragenter',e=>{if(homeFileDrag(e)){e.preventDefault();depth++;if(!active)zone.dataset.drag='';}});
  document.addEventListener('dragover',e=>{if(homeFileDrag(e)){e.preventDefault();e.dataTransfer.dropEffect=active?'none':'copy';}});
  document.addEventListener('dragleave',e=>{if(atStart()&&depth){depth--;if(!depth)resetDrag();}});
  document.addEventListener('drop',e=>{
    if(!homeFileDrag(e))return;
    e.preventDefault();resetDrag();
    const files=Array.from(e.dataTransfer.files||[]);
    if(files.length)void start(files);
  });
  window.addEventListener('pagehide',()=>{generation++;busy(false);input.value='';note.textContent='';help.open=false;resetDrag();});
}
