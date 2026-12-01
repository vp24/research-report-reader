// Cache only the parsed reading model. The session store owns the original PDFs.
// Bound both the number and the serialized size; a miss uses normal PDF extraction.
export function createModelCache({entries=8,characters=6*1024*1024}={}) {
  const saved=new Map();
  let used=0;
  const key=(hash,name)=>JSON.stringify([hash,name]);
  function drop(k) {const entry=saved.get(k);if(entry){saved.delete(k);used-=entry.json.length;}}
  function touch(k,e) {saved.delete(k);saved.set(k,e);}
  return {
    read(hash,name) {
      const k=key(hash,name),e=saved.get(k);
      if(!e)return null;
      touch(k,e);
      return {type:e.type,model:JSON.parse(e.json)};
    },
    keep(hash,name,type,model) {
      if(!hash||!model||entries<1)return;
      const k=key(hash,name),old=saved.get(k);
      if(old){touch(k,old);return;}
      let json;try{json=JSON.stringify(model);}catch{return;}
      if(!json || json.length>characters)return;
      while(saved.size>=entries || used+json.length>characters)drop(saved.keys().next().value);
      saved.set(k,{hash,name,type,json});used+=json.length;
    },
    retain(records) {
      const keep=new Set(records.flatMap(r=>(r.documents||[]).map(d=>key(d.hash,d.name))));
      for(const k of saved.keys())if(!keep.has(k))drop(k);
    },
    clear(){saved.clear();used=0;}
  };
}

export const argusTypeLabel=type=>({'argus-analyst':'Analyst','argus-a6':'A6 Quant','argus-options':'Options'})[type]||'Report';
const normalize=value=>String(value||'').trim().toUpperCase();
const issuer=value=>{
  const s=normalize(value).normalize('NFKC').replace(/&/g,' AND ').replace(/\bINCORPORATED\b/g,'INC').replace(/\bCORPORATION\b/g,'CORP').replace(/\bCOMPANY\b/g,'CO').replace(/\bLIMITED\b/g,'LTD').replace(/[^\p{L}\p{N}]/gu,'');
  return s==='ARGUSRESEARCHREPORT'?'':s;
};
export function exchangeFamily(value) {
  const s=normalize(value);
  return ({NAS:'NASDAQ',NGS:'NASDAQ',NMS:'NASDAQ',NYS:'NYSE',ASE:'AMEX'})[s]||s;
}
export function listingNote(reports) {
  const venues=new Set(reports.map(r=>exchangeFamily(r.exchange)).filter(Boolean));
  if(venues.size<2)return '';
  const named=reports.map(r=>issuer(r.title));
  if(!named[0] || !named.every(n=>n===named[0]))throw new Error('These PDFs print different exchanges and a common issuer could not be verified. Open them separately.');
  return 'The PDFs print different exchanges: '+reports.filter(r=>r.exchange).map(r=>argusTypeLabel(r.type)+' · '+r.exchange).join('; ')+'. Check the original listings before comparing prices.';
}
// Never infer identity from the filename or infer an edition from the latest date.
// Identical PDFs are recognized by their complete byte content, including renamed files.
export function planArgusIntake(records, incoming) {
  const choices=[];
  if(!incoming.length || incoming.some(d=>!d.hash))return {choices};
  const ticker=normalize(incoming[0].ticker);
  for(const record of records) {
    if(record.provider!=='Argus' || !record.documents?.length)continue;
    const old=record.documents;
    const additions=incoming.filter(d=>!old.some(o=>o.hash===d.hash));
    if(!additions.length && incoming.length===old.length)return {existing:record,choices:[]};
    // An exact subset can reopen the existing edition, even with no ticker.
    if(!additions.length){choices.push({record,additions});continue;}
    if(!ticker || normalize(record.ticker)!==ticker || !incoming.every(d=>normalize(d.ticker)===ticker))continue;
    if(old.length+additions.length>3 || old.some(d=>!d.sourceType) ||
       additions.some(d=>old.some(o=>o.sourceType===d.type)))continue;
    const venues=new Set([record.exchange,...old.map(d=>d.exchange),...incoming.map(d=>d.exchange)].map(exchangeFamily).filter(Boolean));
    if(venues.size>1)continue;
    const names=new Set([record.title,...incoming.map(d=>d.title)].map(issuer).filter(Boolean));
    if(names.size>1)continue;
    // Without two matching printed venues, ask for a matching issuer name as well.
    if(!incoming.every(d=>record.exchange && d.exchange && exchangeFamily(record.exchange)===exchangeFamily(d.exchange)) &&
       !incoming.every(d=>issuer(record.title) && issuer(record.title)===issuer(d.title)))continue;
    choices.push({record,additions});
  }
  if(choices.length===1 && !choices[0].additions.length)return {existing:choices[0].record,choices:[]};
  return {choices};
}

// Never describe a target with another source's rating or date in the report list.
export function sourceQuote(bundle) {
  const q=[bundle.analyst,bundle.a6,bundle.options].find(r=>r&&(r.targetPrice||r.rating));
  return {rating:q?.rating||'',targetPrice:q?.targetPrice||'',quoteSource:q?argusTypeLabel(q.type):'',quoteDate:q?.reportDate||''};
}
