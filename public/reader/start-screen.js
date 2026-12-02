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
  let active=false, generation=0, depth=0;
  function resetDrag(){depth=0;delete zone.dataset.drag;}
  function busy(value){
    active=value;input.disabled=value;guide.disabled=value;
    if(!value)progress.textContent='';
  }
  async function start(files) {
    if(active||!atStart())return;
    const epoch=generation;
    error.hidden=true;
    const issue=files&&fileSelectionProblem(files);
    if(issue){error.querySelector('span').textContent=issue;error.hidden=false;return;}
    busy(true);
    progress.textContent=files?'Opening PDF reader…':'Opening Argus importer…';
    try {
      const reader=await loadReader();
      if(epoch!==generation||!atStart())return;
      // Restore the launch control before the dialog records keyboard focus.
      if(!files){busy(false);guide.focus({preventScroll:true});reader.openStartArgus();return;}
      await reader.openStartFiles(files);
    } catch {
      if(epoch!==generation)return;
      error.querySelector('span').textContent='The reader could not start. Check your connection, refresh this tab, and choose the PDF again.';
      error.hidden=false;
    } finally {
      if(epoch===generation){
        busy(false);
        if(files&&atStart()&&document.activeElement===document.body&&!document.querySelector('dialog[open]'))input.focus({preventScroll:true});
      }
    }
  }
  function selection(){
    const files=Array.from(input.files||[]);input.value='';
    if(files.length)void start(files);
  }
  input.addEventListener('change',selection);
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
  window.addEventListener('pagehide',()=>{generation++;busy(false);input.value='';resetDrag();});
}
