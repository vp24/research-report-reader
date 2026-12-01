import {argusTypeLabel} from './session-reading.js';

export function createRelatedArgusDialog(doc) {
  const dialog=doc.getElementById('related-argus-dialog'), title=doc.getElementById('related-title'),
    added=doc.getElementById('related-incoming'), picker=doc.getElementById('related-select'), kept=doc.getElementById('related-kept'),
    attach=doc.getElementById('attach-related-argus'), separate=doc.getElementById('separate-related-argus'), cancel=doc.getElementById('cancel-related-argus');
  let pending=null,choices=[];
  const label=(type,date)=>argusTypeLabel(type)+' · '+(date||'Date unavailable');
  function row(target,text){const li=doc.createElement('li');li.textContent=text;target.append(li);}
  function draw() {
    const choice=picker.value===''?null:choices[Number(picker.value)];
    kept.replaceChildren();added.replaceChildren();attach.disabled=!choice;
    attach.textContent=choice && !choice.additions.length?'Open existing report':'Add to this report';
    if(choice)for(const d of choice.record.documents)row(kept,label(d.sourceType,d.reportDate));
    else row(kept,'Choose an edition to see its sources.');
    for(const d of choices[0]?.incoming||[])row(added,label(d.type,d.reportDate)+(choice?.record.documents.some(o=>o.hash===d.hash)?' · Already included':''));
  }
  function finish(result) {
    const resolve=pending;pending=null;choices=[];
    if(dialog.open)dialog.close();
    title.textContent='';added.replaceChildren();kept.replaceChildren();picker.replaceChildren();
    resolve?.(result);
  }
  attach.onclick=()=>finish({kind:'existing',choice:choices[Number(picker.value)]});
  separate.onclick=()=>finish({kind:'separate'});
  cancel.onclick=()=>finish({kind:'cancel'});
  dialog.addEventListener('cancel',e=>{e.preventDefault();finish({kind:'cancel'});});
  dialog.addEventListener('close',()=>{if(!dialog.open && pending)finish({kind:'cancel'});});
  picker.onchange=draw;
  return {dialog,ask(matches,incoming,currentId) {
    if(pending || !matches.length)return Promise.resolve({kind:'cancel'});
    choices=matches.map(c=>({...c,incoming}));
    title.textContent='Open '+(incoming[0].ticker||'Argus')+' sources together?';
    if(choices.length>1){const o=doc.createElement('option');o.value='';o.textContent='Choose an edition…';picker.append(o);}
    const captions=choices.map(({record:r})=>[r.documents.map(d=>label(d.sourceType,d.reportDate)).join(' / '),r.targetPrice && r.quoteSource+' target '+r.targetPrice,r.fileName].filter(Boolean).join(' · '));
    for(const [i,c] of choices.entries()){
      const o=doc.createElement('option');o.value=String(i);
      o.textContent=captions[i]+(captions.filter(s=>s===captions[i]).length>1?' · Entry '+(i+1):'')+(c.record.id===currentId?' · Currently viewing':'');picker.append(o);
    }
    picker.parentElement.hidden=choices.length<2;picker.value=choices.length>1?'':'0';draw();
    return new Promise(resolve=>{pending=resolve;dialog.showModal();(choices.length>1?picker:attach).focus({preventScroll:true});});
  },reset(){finish({kind:'cancel'});}};
}
