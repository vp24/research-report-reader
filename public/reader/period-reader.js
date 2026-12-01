import {readCell,specified} from './reading-cell.js';

// Every entry points to existing source cells. Unlabelled years, summary columns
// and annual totals inferred from quarters have no place in the period index.
export function sourcePeriods(tables) {
  const periods=new Map(),heads=new Map();
  for(const table of tables) {
    const first=table.tHead?.rows[0];if(!first)continue;
    let start=1;
    for(const head of Array.from(first.cells).slice(1)) {
      const span=head.colSpan||1,year=head.dataset.fiscalYear;
      const printed=(head.dataset.printedPeriod??head.querySelector('.metric-period')?.textContent??head.textContent.split(' · ')[0]).trim();
      if(year && printed && !['summary','peer'].includes(head.dataset.periodType)) {
        const annual=printed===year || printed.toUpperCase().replace(/\s+/g,'')==='FY'+year;
        const key=JSON.stringify([year,annual?'':printed]), label=annual?'FY '+year:printed.includes(year)?printed:'FY '+year+' · '+printed;
        if(!periods.has(key))periods.set(key,{year,label,key,annual,sections:new Map()});
        const entry=periods.get(key);
        if(!entry.sections.has(table))entry.sections.set(table,[]);
        entry.sections.get(table).push({start,span,head});heads.set(head,entry);
      }
      start+=span;
    }
  }
  return {periods,heads};
}

export function installPeriodReader(doc,onSource,reportName=()=>'') {
  const el=(tag,cls,text)=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;};
  const dialog=el('dialog','metric-reader period-reader');dialog.id='period-reader';dialog.setAttribute('aria-labelledby','period-reader-title');
  const header=el('header'),title=el('h2','','Figures by period'),close=el('button','period-close','Close');title.id='period-reader-title';close.type='button';
  const headingText=el('div','reading-title'),company=el('small','reading-company');company.hidden=true;headingText.append(company,title);header.append(headingText,close);
  const picker=el('div','metric-picker'),label=el('label','','Fiscal period'),select=el('select');select.id='period-choice';label.htmlFor=select.id;
  const context=el('p','metric-series-context');context.id='period-reader-context';context.setAttribute('role','status');
  picker.append(label,select,context);
  const list=el('div','metric-list-scroll period-list');dialog.append(header,picker,list);doc.body.append(dialog);
  let index=null,trigger=null;
  function render() {
    list.replaceChildren();const chosen=index?.periods.get(select.value);if(!chosen)return;
    let figures=0;
    const currentTables=[...chosen.sections.keys()];
    const common=k=>currentTables[0]?.dataset[k]&&currentTables.every(t=>t.dataset[k]===currentTables[0].dataset[k])?currentTables[0].dataset[k]:'';
    const source=common('seriesSource'),published=common('seriesReportDate');
    for(const [table,columns] of chosen.sections){
      const lines=[];
      for(const row of table.querySelectorAll('tbody tr[data-series-label]')){
        for(const {start,span,head} of columns)for(let i=start;i<start+span;i++){
          const td=row.cells[i];if(td)lines.push({row,td,...readCell(td,head)});
        }
      }
      if(!lines.length)continue;
      figures+=lines.length;
      const section=el('section','period-group'),heading=el('div','period-group-title');
      heading.append(el('h3','',table.dataset.seriesGroup||'Financial table'));
      const commonDate=lines[0].p.modelDate && lines.every(v=>v.p.modelDate===lines[0].p.modelDate)?lines[0].p.modelDate:'';
      const end=lines[0].row.dataset.seriesFiscalEnd,commonEnd=end&&lines.every(v=>v.row.dataset.seriesFiscalEnd===end)?end:'';
      const groupContext=[!source&&table.dataset.seriesSource,commonEnd && 'FY ends '+commonEnd, !published&&table.dataset.seriesReportDate&&'Report '+table.dataset.seriesReportDate,commonDate && commonDate!==table.dataset.seriesReportDate?'Model '+commonDate:null].filter(Boolean);
      if(groupContext.length)heading.append(el('small','',groupContext.join(' · ')));section.append(heading);
      const ul=el('ul');section.append(ul);
      for(const {row,td,p,kind,value,canOpen} of lines){
        const li=el('li'),line=el(canOpen?'button':'div','metric-line period-line');
        const left=el('span','series-period'),right=el('span','series-value');
        left.append(el('strong','',row.dataset.seriesLabel));
        const unit=row.cells[0].querySelector('.metric-unit')?.textContent || p.unit;
        const parts=[kind,p.estimateSource,unit,p.basis,!commonEnd&&row.dataset.seriesFiscalEnd&&'FY ends '+row.dataset.seriesFiscalEnd,!commonDate&&p.modelDate&&'Model '+p.modelDate].filter(specified);
        if(parts.length)left.append(el('small','',parts.join(' · ')));
        if(row.dataset.seriesContext)left.append(el('small',row.dataset.seriesConflict==='true'?'period-edition metric-conflict':'period-edition',row.dataset.seriesContext));
        right.append(el('strong','period-value',value));
        if(canOpen){line.type='button';right.append(el('small','','PDF p. '+td.dataset.sourcePage+' ›'));line.onclick=()=>{line.focus({preventScroll:true});onSource(td);};}
        line.append(left,right);li.append(line);ul.append(li);
      }
      list.append(section);
    }
    context.replaceChildren();
    const provenance=[source,published&&'Report '+published].filter(Boolean).join(' · ');
    if(provenance)context.append(el('span','period-source',provenance));
    context.append(el('span','period-count',figures+' '+(figures===1?'figure':'figures')));list.scrollTop=0;
  }
  function clear(){index=null;list.replaceChildren();select.replaceChildren();context.textContent='';company.textContent='';company.hidden=true;company.removeAttribute('title');}
  doc.addEventListener('reader:read-period',e=>{
    if(dialog.open)return;
    const data=sourcePeriods(e.detail.tables),initial=data.heads.get(e.detail.head);if(!initial)return;
    clear();index=data;trigger=e.detail.trigger;company.textContent=reportName()||'';company.hidden=!company.textContent;if(!company.hidden)company.title=company.textContent;
    const years=new Map();
    for(const entry of index.periods.values()){
      if(!years.has(entry.year))years.set(entry.year,[]);years.get(entry.year).push(entry);
    }
    for(const [year,entries] of [...years].sort(([a],[b])=>a.localeCompare(b,undefined,{numeric:true}))){
      const group=el('optgroup');group.label='FY '+year;
      for(const entry of entries){const option=el('option','',entry.label);option.value=entry.key;group.append(option);}select.append(group);
    }
    select.value=initial.key;render();dialog.showModal();close.focus({preventScroll:true});
  });
  select.onchange=render;close.onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>{if(dialog.open)return;clear();if(trigger?.isConnected&&!trigger.closest('[hidden]'))trigger.focus({preventScroll:true});trigger=null;});
  return {dialog,close(){trigger=null;if(dialog.open)dialog.close();clear();}};
}

// Make the period itself the entry point; keep existing table structure and text.
export function linkPeriodHeadings(root,tables) {
  const doc=root.ownerDocument;
  for(const head of sourcePeriods(tables).heads.keys()){
    const button=doc.createElement('button');button.className='period-name-link';button.type='button';button.setAttribute('aria-haspopup','dialog');
    // Keep the header's own accessible name (including 'Type unclear' or 'By row').
    // The button names the action separately; table navigation still announces the column.
    const name=head.getAttribute('aria-label') || [...head.childNodes].map(node=>node.textContent.trim()).filter(Boolean).join(' ').replace(/\s+/g,' ').trim();
    head.setAttribute('aria-label',name);
    button.setAttribute('aria-label',name+' · Read figures for this period');
    while(head.firstChild)button.append(head.firstChild);head.append(button);
    button.onclick=()=>root.dispatchEvent(new doc.defaultView.CustomEvent('reader:read-period',{bubbles:true,detail:{tables,head,trigger:button}}));
  }
}
