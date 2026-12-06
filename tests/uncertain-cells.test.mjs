import test from 'node:test';
import assert from 'node:assert/strict';
import {DOMMatrix,ImageData,Path2D} from '@napi-rs/canvas';
import {extractPdfDocument} from '../public/reader/pdf-document.js';
import {analyzeReport,buildPlainTextSummary} from '../public/reader/parser.js';
import {parseArgusDocument,combineParsedArgusReports,buildArgusPlainTextSummary} from '../public/reader/argus-parser.js';
import {createSnapshot} from '../public/reader/report-comparison.js';
import {alignmentExample} from './sample-pdf.mjs';
Object.assign(globalThis,{DOMMatrix,ImageData,Path2D});
const pdfjs=await import('../public/reader/vendor/pdf.min.mjs');
pdfjs.GlobalWorkerOptions.workerSrc=new URL('../public/reader/vendor/pdf.worker.min.mjs',import.meta.url).href;
const pdf=(...args)=>extractPdfDocument(pdfjs,new Uint8Array(alignmentExample(...args)));
const raw=['(4.50)',null,'0','N/A'], checks=['aligned','review-alignment','aligned','aligned'];
test('Morningstar keeps the source year, sign, zero, and printed missing marker beside a damaged cell',async()=>{
 const d=await pdf(),r=analyzeReport(d.text,{},{document:d}),m=r.forecastModel.importantMetrics.groups.flatMap(g=>g.metrics).find(m=>m.id==='revenue');
 assert.deepEqual(m.series.map(x=>x.value),raw);assert.deepEqual(m.series.map(x=>x.validation),checks);
 assert.deepEqual(m.series.map(x=>x.period),['actual','actual','forecast','forecast']);
 assert.deepEqual(m.series.map(x=>x.sourcePrecision),['value','row','value','value']);
 const row=r.forecastModel.tables[0].rows[0];assert.deepEqual(row.cells.map(x=>x.status),['number','not-captured','number','source-missing']);
 assert.equal(row.cells[0].value,-4.5);assert.equal(row.cells[2].value,0);
 const rev=r.forecastModel.importantMetrics.revisions.metrics[0],source=rev.pairSources['2038'];
 assert.equal(source.current.validation,'aligned');assert.equal(source.prior.validation,'review-alignment');assert.equal(source.prior.sourcePrecision,'row');
 assert.deepEqual(rev.pairs.map(v=>[v.current,v.prior]),[['(4.50)',null],['0','N/A']]);
 assert.ok(r.forecastModel.captureIssues.some(x=>x.reason.includes('2038 Prior')&&x.sourcePage===3));
 const out=buildPlainTextSummary(r);assert.match(out,/2038: current \(4\.50\); prior Check source alignment/);assert.match(out,/2039: current 0; prior N\/A/);
 assert.match(out,/Revenue \(EUR Bil\)\t\(4\.50\)\tCheck source alignment\t0\tN\/A/);
 const snap=createSnapshot({documents:[]},r,'morningstar').items.filter(i=>i.table==='Financials');
 assert.deepEqual(snap.map(x=>x.raw),raw);assert.deepEqual(snap.map(x=>x.validation),checks);
});
test('Argus historicals preserve the unaffected years and flag the questionable year in the export',async()=>{
 const d=await pdf('argus'),r=parseArgusDocument({...d,rawText:d.text,type:'argus-analyst'}),t=r.tables.find(t=>t.rows.some(x=>x.label==='Adjusted earnings')),row=t.rows.find(x=>x.label==='Adjusted earnings');
 assert.deepEqual(row.values,raw);assert.deepEqual(row.cells.map(x=>x.validation),checks);assert.deepEqual(t.columns,['2036','2037','2038','2039']);
 assert.match(buildArgusPlainTextSummary(combineParsedArgusReports([r])),/Adjusted earnings\t\(4\.50\)\tCheck source alignment\t0\tN\/A/);
});
test('a number outside the printed grid requires checking the original row; no year is guessed',async()=>{
 const d=await pdf('morningstar',true),r=analyzeReport(d.text,{},{document:d}),row=r.forecastModel.tables[0].rows[0];
 assert.equal(row.validation,'review-alignment');assert.ok(row.values.every(v=>v===null));assert.ok(row.cellBounds.every(v=>v===null));assert.ok(row.rawValues.includes('6.60'));
});
