import {fileSelectionProblem,readLocalPdf} from './start-screen.js';
// Stage files before opening so users can add the three report types in any order.
export function createArgusImporter({ inspect, validate, commit }) {
  const dialog = document.createElement('dialog');
  dialog.id = 'argus-import-dialog';
  dialog.className = 'argus-import-dialog';
  dialog.setAttribute('aria-labelledby', 'argus-import-title');
  dialog.innerHTML = `<header><div><h2 id="argus-import-title">Add Argus reports</h2><p>One PDF is enough. You can also combine Analyst, A6 and Options reports for <strong>the same company</strong>.</p></div><button type="button" data-close aria-label="Close Argus import">✕</button></header>
    <div class="argus-import-drop"><input type="file" id="argus-add-files" class="native-pdf-picker" accept="application/pdf,.pdf" multiple aria-label="Choose Argus PDFs"><span>or drop PDFs here · up to three files</span><small>The app identifies each report automatically. No renaming or sorting needed.</small></div>
    <p id="argus-import-company" aria-live="polite">The Analyst PDF contains forecasts and analyst commentary.</p><p id="argus-date-warning" class="import-date-warning" hidden></p><p id="argus-listing-warning" class="import-date-warning" hidden></p>
    <div id="argus-import-slots"></div><p id="argus-import-error" role="alert" hidden></p>
    <footer><span id="argus-import-status" role="status">No files added</span><button type="button" data-close>Cancel</button><button type="button" id="argus-open-report" disabled>Open report</button></footer>`;
  document.body.append(dialog);
  let generation = 0;
  let documents = [], busy = false, updateId = null, savedTypes = new Set();
  const slots = dialog.querySelector('#argus-import-slots');
  const error = dialog.querySelector('#argus-import-error');
  const company = dialog.querySelector('#argus-import-company');
  const status = dialog.querySelector('#argus-import-status');
  const openButton = dialog.querySelector('#argus-open-report');
  const addButton = dialog.querySelector('#argus-add-files');
  const types = [
    ['argus-analyst','Analyst report','Forecasts, target price and analyst reasoning'],
    ['argus-a6','A6 quantitative report','Quantitative rating, target and financial history'],
    ['argus-options','Options report','Options strategies and their stated risks']
  ];
  function render(message) {
    slots.replaceChildren();
    for (const [type, label, description] of types) {
      const source = documents.find(d => d.type === type);
      if (!source) continue;
      const row = document.createElement('div');row.className = 'argus-import-slot added';
      const copy = document.createElement('div');
      const heading = document.createElement('strong');heading.textContent = label;
      const detail = document.createElement('small');detail.textContent = description;
      const file = document.createElement('span');file.textContent = source.name;
      copy.append(heading,detail,file);row.append(copy);
      if (savedTypes.has(type)) {
        const saved=document.createElement("span");saved.textContent="Already added";row.append(saved);
      } else {
        const remove = document.createElement('button');remove.type='button';remove.textContent='Remove';remove.disabled=busy;
        remove.setAttribute('aria-label',`Remove ${label}`);
        remove.onclick = () => { documents=documents.filter(d=>d!==source);error.hidden=true;render(); };
        row.append(remove);
      }
      slots.append(row);
    }
    const bundle = documents.length ? validate(documents) : null;
    company.textContent = bundle ? [bundle.title,bundle.ticker && `(${bundle.ticker})`].filter(Boolean).join(' ') : 'The Analyst PDF contains forecasts and analyst commentary.';
    const dates=(bundle?.reports || []).filter(r=>r.reportDate);const warning=dialog.querySelector('#argus-date-warning');warning.hidden=new Set(dates.map(r=>r.reportDate)).size<2;warning.textContent='These sources have different report dates: '+dates.map(r=>`${r.label}: ${r.reportDate}`).join(' · ')+'. Each source keeps its own date and forecasts.';
    const listing=dialog.querySelector('#argus-listing-warning');listing.textContent=bundle?.listingNote||'';listing.hidden=!listing.textContent;
    const ready = documents.length === 1 ? '1 PDF ready to open' : `${documents.length} PDFs ready to open`;
    status.textContent = message || (updateId && documents.length === savedTypes.size
      ? 'Choose a different report type to add' : documents.length ? ready : 'No files added');
    addButton.setAttribute('aria-label',documents.length?'Add more Argus PDFs':'Choose Argus PDFs');
    addButton.disabled = busy || documents.length === 3;
    openButton.textContent = updateId ? 'Open updated report' : 'Open report';
    openButton.disabled = busy || !documents.length || (updateId && documents.length === savedTypes.size);
    dialog.querySelectorAll('[data-close]').forEach(b=>b.disabled=busy);
    dialog.setAttribute('aria-busy',String(busy));
  }
  async function add(files,fromDevice=false) {
    if (busy || !files?.length) return;
    const token=generation;
    error.hidden=true;busy=true;render('Reading and identifying PDFs…');
    try {
      if (files.length>3) throw new Error('Choose up to three Argus PDFs at a time.');
      if(fromDevice){
        const issue=fileSelectionProblem(files);if(issue)throw new Error(issue);
        const docs=[];
        for(const file of files){docs.push(await readLocalPdf(file));if(token!==generation)return;}
        files=docs;
      }
      const incoming=await inspect(files);
      if(token!==generation)return;
      const fresh=incoming.filter(d=>!documents.some(old=>d.contentHash && d.contentHash===old.contentHash));
      const candidate=[...documents,...fresh];
      const seen=new Set();
      for (const source of candidate) {
        if (seen.has(source.type)) throw new Error('A different PDF of this report type is already here. Open the other edition separately.');
        seen.add(source.type);
      }
      validate(candidate); // Reject mixed companies before changing the staged selection.
      documents=candidate;
    } catch(e) { if(token!==generation)return;error.textContent=e.message || 'The PDF could not be added.';error.hidden=false; }
    finally { if(token===generation){busy=false;render();} }
  }
  function selected() {
    if(busy||!dialog.open)return;
    const files=Array.from(addButton.files||[]);
    if(!files.length)return;
    addButton.value='';
    void add(files,true);
  }
  addButton.addEventListener('input',selected);
  addButton.addEventListener('change',selected);
  window.addEventListener('focus',selected);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)selected();});
  openButton.onclick=async()=>{
    if(busy||!documents.length)return;
    const token=generation;busy=true;error.hidden=true;render('Opening report…');
    try {
      const done=await commit(documents,updateId);if(token!==generation)return;
      if(done){dialog.close();documents=[];}
      else {error.textContent='The report could not be opened. Your files remain selected; check the message on the report page.';error.hidden=false;}
    } catch(e) {if(token===generation){error.textContent=e.message;error.hidden=false;}}
    finally {if(token===generation){busy=false;render();}}
  };
  dialog.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>{if(!busy)dialog.close();});
  dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
  dialog.addEventListener('close',()=>{if(!dialog.open){generation++;busy=false;documents=[];savedTypes.clear();updateId=null;slots.replaceChildren();}});
  for(const name of ['dragenter','dragover','dragleave'])dialog.addEventListener(name,e=>{e.preventDefault();e.stopPropagation();});
  dialog.addEventListener('drop',e=>{
    e.preventDefault();e.stopPropagation();
    void add(Array.from(e.dataTransfer?.files||[]),true);
  });
  return {
    show: async (initial=[], recordId=null) => {
      if(busy)return;
      const token=++generation;documents=[];savedTypes=new Set();updateId=recordId;error.hidden=true;
      dialog.querySelector('#argus-import-title').textContent=recordId ? 'Add another Argus PDF' : 'Add Argus reports';
      render();if(!dialog.open)dialog.showModal();
      if(initial.length)await add(initial);
      if(recordId&&token===generation){savedTypes=new Set(documents.map(d=>d.type));render();}
    },
    reset: () => { generation++;busy=false;documents=[];savedTypes.clear();updateId=null;if(dialog.open)dialog.close();slots.replaceChildren();company.textContent='';status.textContent='';error.textContent='';error.hidden=true;const warning=dialog.querySelector('#argus-date-warning');warning.textContent='';warning.hidden=true;const listing=dialog.querySelector('#argus-listing-warning');listing.textContent='';listing.hidden=true; },
    isOpen: () => dialog.open
  };
}
