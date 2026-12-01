import {test} from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {readCell} from '../public/reader/reading-cell.js';
import {sourcePeriods,linkPeriodHeadings,installPeriodReader} from '../public/reader/period-reader.js';

const surface=(html='')=>{const dom=new JSDOM('<body>'+html+'</body>');const {window:w}=dom;
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
 w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'));};
 return dom;};

test('only printed fiscal periods become headings; peer years, averages, unlabelled years and aggregate placeholders cannot leak into a fiscal year',()=>{
 const dom=surface('<table><thead><tr><th>Metric</th><th>3 yr avg</th><th data-fiscal-year="2044" data-period-type="peer">2044</th><th data-fiscal-year="2044" data-period-type="summary">3 Year CAGR</th><th data-fiscal-year="2044">FY 2044</th><th data-fiscal-year="2044">H2</th><th data-fiscal-year="2045">H2</th></tr></thead><tbody></tbody></table>');
 const t=dom.window.document.querySelector('table'),data=sourcePeriods([t]);
 assert.deepEqual([...data.periods.values()].map(p=>p.label),['FY 2044','FY 2044 · H2','FY 2045 · H2']);assert.deepEqual([...data.heads.values()].map(p=>p.sections.get(t)[0].start),[4,5,6]);
 linkPeriodHeadings(t,[t]);assert.equal(t.querySelectorAll('button').length,3);assert.equal(t.querySelector('[data-period-type="peer"] button'),null);dom.window.close();
});

test('multiple fiscal-year variants preserve both columns; quarterly-only reports do not generate annual totals',()=>{
 const dom=surface('<table><thead><tr><th rowspan="2">Metric</th><th colspan="2" data-fiscal-year="2091">2091</th></tr><tr><th>Current</th><th>Prior</th></tr></thead></table><table><thead><tr><th>Metric</th><th data-fiscal-year="2092">Q3</th></tr></thead></table>');
 const ts=[...dom.window.document.querySelectorAll('table')], periods=[...sourcePeriods(ts).periods.values()];
 assert.deepEqual(periods.map(x=>x.label),['FY 2091','FY 2092 · Q3']);assert.equal(periods[0].sections.get(ts[0])[0].span,2);dom.window.close();
});

test('a figure without a known PDF page retains its printed text, kind and basis without inventing a source link',()=>{
 const dom=surface('<table><thead><tr><th data-fiscal-year="2031">2031</th></tr></thead><tbody><tr><td>$0</td></tr></tbody></table>');
 const d=dom.window.document,td=d.querySelector('td'),h=d.querySelector('th');
 td.dataset.evidence=JSON.stringify({raw:'0.00',kind:'forecast',basis:'adjusted',period:'2031'});
 assert.deepEqual([readCell(td,h).value,readCell(td,h).canOpen,readCell(td,h).p.basis,readCell(td,h).kind],['0.00',false,'adjusted','Forecast']);
 td.textContent='Review';td.dataset.evidence=JSON.stringify({raw:'503',status:'Ambiguous alignment'});assert.equal(readCell(td,h).value,'Review');delete td.dataset.evidence;td.textContent='·';assert.equal(readCell(td,h).value,'Not in source row');dom.window.close();
});

test('same-year rows with mixed estimate sources keep their status, basis and missing page in the period sheet',()=>{
 const dom=surface('<main><table><thead><tr><th>Metric</th><th data-fiscal-year="2070" data-printed-period="2070" data-period-type="mixed">2070 · By row</th></tr></thead><tbody></tbody></table></main>');
 const d=dom.window.document,t=d.querySelector('table'),body=t.tBodies[0],source=[];
 for(const [label,raw,kind,src,basis,page] of [['EPS','0.25','actual',null,'GAAP','2'],['EPS','0.25','forecast','consensus','adjusted','5'],['EPS','(0.10)','forecast','management guidance','adjusted',null]]){
   const tr=body.insertRow();tr.dataset.seriesLabel=label;const th=d.createElement('th');th.textContent=label;tr.append(th);
   const cell=tr.insertCell();cell.textContent=raw;cell.dataset.evidence=JSON.stringify({metric:label,raw,kind,estimateSource:src,basis});if(page){cell.dataset.sourceType='argus-analyst';cell.dataset.sourcePage=page;}
 }
 const reader=installPeriodReader(d,td=>source.push(td.dataset.sourcePage));linkPeriodHeadings(t,[t]);t.querySelector('button').click();
 const lines=[...reader.dialog.querySelectorAll('.period-line')];assert.equal(lines.length,3);assert.match(lines[0].textContent,/Actual · GAAP/);assert.match(lines[1].textContent,/Forecast · consensus · adjusted/);assert.match(lines[2].textContent,/Forecast · management guidance · adjusted/);assert.equal(lines[2].tagName,'DIV');lines[1].click();assert.deepEqual(source,['5']);reader.close();assert.equal(reader.dialog.querySelectorAll('option,.period-line').length,0);dom.window.close();
});

test('a printed issuer and symbol beside the masthead take precedence over a download name; an incidental peer name does not',async()=>{
 const {analyzeReport}=await import('../public/reader/parser.js');
 const report=(lines)=>analyzeReport(lines.join('\n'),{},{title:'download-9'});
 const direct=report(['Morningstar Equity Analyst Report','Île Nord SA (XT.7)','Report as of 9 May 2044','Business Description','Operations.']);
 assert.equal(direct.title,'Île Nord SA');assert.equal(direct.ticker,'XT.7');
 const other=report(['Morningstar Equity Analyst Report','Business Description','Peer Ferries (OTHR)','Report as of 9 May 2044']);
 assert.notEqual(other.title,'Peer Ferries');assert.notEqual(other.ticker,'OTHR');
 const units=report(['Morningstar Equity Analyst Report','Revenue (USD)','Report as of 9 May 2044']);assert.notEqual(units.ticker,'USD');
});
