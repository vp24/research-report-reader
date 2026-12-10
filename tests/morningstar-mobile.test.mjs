import test from 'node:test';
import assert from 'node:assert/strict';
import {DOMMatrix, ImageData, Path2D} from '@napi-rs/canvas';
import {extractPdfDocument, positionedLines} from '../public/reader/pdf-document.js';
import {analyzeReport, buildPlainTextSummary} from '../public/reader/parser.js';
import {pdfFromPages, morningstarCasePages as pages, casePoints as points} from './sample-pdf.mjs';

Object.assign(globalThis, {DOMMatrix,ImageData,Path2D});
const pdfjs=await import('../public/reader/vendor/pdf.min.mjs');
pdfjs.GlobalWorkerOptions.workerSrc=new URL('../public/reader/vendor/pdf.worker.min.mjs',import.meta.url).href;

const read=doc=>analyzeReport(doc.text,{}, {document:doc,fileName:'Example.pdf'});
const pdf=await extractPdfDocument(pdfjs,pdfFromPages(pages));
const report=read(pdf);
const exported=buildPlainTextSummary(report);
const section=(r,id)=>r.sections.find(s=>s.id===id);

test('printed cases span a peer table without swallowing the sidebar or losing a bullet',()=>{
  const bears=section(report,'bears');
  assert.deepEqual(bears.bullets,points);
  assert.deepEqual(bears.sourcePages,[1,2]);
  assert.equal(bears.sourcePage,1);
  assert.doesNotMatch(bears.sourceText,/Sector|Industrial|Investment Style|Equity Analyst/);
  assert.match(section(report,'companyProfile').sourceText,/fictional manufacturer/);
  assert.match(exported,/BEARS SAY\nSource: report pages 1, 2/);
  for(const point of points)assert.ok(exported.includes(point));
});
test('do not stitch an unbounded grid or a different column into the analyst text',()=>{
  for(const mutate of [
    items=>items.filter(i=>i.text!=='Investment Style'),
    items=>[...items,{...items.find(i=>i.text.startsWith('without enough')),x:425,text:'Other column.'}],
    items=>items.map(i=>i.text.startsWith('without enough')?{...i,x:40}:i),
    items=>items.filter(i=>i.text!=='Economic Moat')
  ]){
    const changed=structuredClone(pdf),page=changed.pages[1];
    page.items=mutate(page.items);page.lines=positionedLines(page.items);
    assert.ok(!section(read(changed),'bears').sourcePages?.includes(2));
  }
});
test('dated rating glyphs are readable and scoped to their own source, with original tokens intact',()=>{
  assert.equal(report.facts.starRating,'3 stars');
  assert.equal(report.facts.reportDate,'8 May 2042');
  assert.equal(report.factEvidence.starRating?.date,'6 May 2042 14:31, UTC');
  assert.equal(report.factEvidence.starRating?.sourcePage,1);
  assert.match(exported,/Morningstar Rating\t3 stars · 6 May 2042 14:31, UTC\t1 star · 2 May 2042 08:00, UTC\tQQQQQQ 7 May 2042\tN\/A/);
  const peers=report.forecastModel.supplementalTables.find(t=>t.id==='competitors');
  assert.equal(peers.rows.find(r=>r.label==='Morningstar Rating').cells[0].raw,'QQQ 6 May 2042 14:31, UTC');
});
test('DCF units follow the source scale, without applying it to a per-share amount',()=>{
  assert.match(exported,/Total Firm Value \(EUR Bil\)\t48\.7/);
  assert.match(exported,/Projected Diluted Shares \(shares Bil\)\t1\.3/);
  assert.match(exported,/Fair Value per Share \(EUR\)\t37\.46/);
});
test('shifting the financials preserves year roles, distinct model dates and raw figures',async()=>{
  for(const extra of [0,1]){
    const d=await extractPdfDocument(pdfjs,pdfFromPages([...pages.slice(0,2),...(extra?[[[32,700,'Appendix note']]]:[]),pages[2]]));
    const model=read(d).forecastModel;
    const annual=model.tables[0].rows[0].cells;
    assert.deepEqual(annual.map(c=>[c.periodType,c.raw,c.sourcePage,c.modelDate]),[
      ['actual','8.75',3+extra,'1 Mar 2042'],['forecast','9.01',3+extra,'1 Mar 2042']]);
    const revisions=model.supplementalTables.find(t=>t.id==='forecastRevisions').rows[0].cells;
    assert.deepEqual(revisions.map(c=>[c.variant,c.raw,c.modelDate,c.sourcePage]),[
      ['current','9.01','7 May 2042',3+extra],['prior','8.93','1 Mar 2042',3+extra]]);
  }
});

test('a ticker, an undated glyph or a peer rating cannot supply the cover timestamp',()=>{
  const missing=structuredClone(pdf),cover=missing.pages[0];
  cover.items=cover.items.filter(i=>i.text!=='6 May 2042 14:31, UTC');
  cover.lines=positionedLines(cover.items);
  assert.equal(read(missing).factEvidence.starRating,undefined);
});
test('a following column without a marked bullet cannot start an analyst list',()=>{
  const changed=structuredClone(pdf),cover=changed.pages[0];
  cover.items=cover.items.filter(i=>i.text!=='u');
  cover.lines=positionedLines(cover.items);
  assert.equal(section(read(changed),'bears').sourcePages,undefined);
});
