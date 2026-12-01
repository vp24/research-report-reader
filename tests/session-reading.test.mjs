import test from 'node:test';
import assert from 'node:assert/strict';
import {createModelCache,planArgusIntake,sourceQuote,listingNote} from '../public/reader/session-reading.js';
import {combineParsedArgusReports} from '../public/reader/argus-parser.js';
const identity={ticker:'IMTL',title:'Imaginary Instruments, Inc.',exchange:'NYSE'};
const doc=(hash,k)=>({hash,type:'argus-'+k,name:'report.pdf',...identity});
const record=(id,source,extra={})=>({id,provider:'Argus',...identity,...extra,documents:source.map(d=>({hash:d.hash,sourceType:d.type,name:d.name}))});
const annual=doc('a','analyst'),quant=doc('b','a6'),options=doc('c','options');
const one=record('one',[annual]),two=record('two',[doc('a2','analyst')]);

test('a second source can attach without another copy of a reselected PDF',()=>{
 const input=[{...annual,name:'a completely different filename.pdf'},quant];
 const {choices,existing}=planArgusIntake([one],input);
 assert.equal(existing,undefined);assert.equal(choices.length,1);assert.equal(choices[0].record.id,one.id);assert.deepEqual(choices[0].additions,[quant]);
 assert.equal(planArgusIntake([record('full',[annual,quant,options])],[quant]).existing.id,'full');
});
test('two editions with room for the new source are choices; filenames or the list order do not decide',()=>{
 const match=planArgusIntake([two,one],[quant]);
 assert.equal(match.existing,undefined);assert.deepEqual(match.choices.map(c=>c.record.id).sort(),['one','two']);
 const third=doc('third','analyst');assert.deepEqual(planArgusIntake([two,one],[third]).choices,[]);
});
test('suggestions require a compatible printed identity and source type',()=>{
 for(const mismatch of [{ticker:'IMTX'},{ticker:null},{exchange:'LSE'},{title:'Imaginary Tools LLC'}])
  assert.deepEqual(planArgusIntake([one],[{...quant,...mismatch}]).choices,[]);
 assert.equal(planArgusIntake([one],[{...quant,exchange:'NYS',title:'Imaginary Instruments Incorporated'}]).choices.length,1);
 assert.deepEqual(planArgusIntake([record('no-name',[annual],{exchange:'',title:'Argus research report'})],[{...quant,exchange:'',title:''}]).choices,[]);
 assert.throws(()=>combineParsedArgusReports([annual,{...quant,exchange:'LSE',title:'Different Company'}]),/different exchanges/);
 assert.match(listingNote([annual,{...quant,exchange:'LSE'}]),/Analyst · NYSE; A6 Quant · LSE/);
});
test('a matching subset shared by editions is not opened silently; an exact stored set is unambiguous',()=>{
 const a=record('may',[annual,quant]),b=record('june',[doc('a2','analyst'),quant]);
 assert.equal(planArgusIntake([a,b],[quant]).choices.length,2);
 assert.equal(planArgusIntake([b,a],[quant,annual]).existing.id,'may');
 assert.equal(planArgusIntake([record('unidentified',[annual],{ticker:''})],[{...annual,ticker:''}]).existing.id,'unidentified');
});
test('the sidebar quote uses one source for its label, rating, target and date',()=>{
 const model={a6:{type:'argus-a6',targetPrice:'97.30',rating:'BUY',reportDate:'2 Jun'},options:{type:'argus-options',rating:'SELL',reportDate:'5 Jun'}};
 assert.deepEqual(sourceQuote(model),{rating:'BUY',targetPrice:'97.30',quoteDate:'2 Jun',quoteSource:'A6 Quant'});
 model.analyst={type:'argus-analyst',rating:'HOLD',reportDate:'7 Jun'};
 assert.deepEqual(sourceQuote(model),{rating:'HOLD',targetPrice:'',quoteDate:'7 Jun',quoteSource:'Analyst'});
});
test('cached models keep exact printed figures and evidence isolated by PDF bytes and filename',()=>{
 const c=createModelCache(),model={values:['(1.20)','0','N/A',null],page:3,date:'May',unit:'EUR Mil',period:'forecast'};
 c.keep('hash','same.pdf','morningstar',model);model.values[0]='changed';
 const hit=c.read('hash','same.pdf');assert.equal(hit.model.values[0],'(1.20)');hit.model.values[0]='other';
 assert.deepEqual(c.read('hash','same.pdf').model.values,['(1.20)','0','N/A',null]);
 assert.equal(c.read('hash','new.pdf'),null);assert.equal(c.read('different hash','same.pdf'),null);
});
test('bounded session cache evicts least recently used entries, skips oversize entries and clears removed PDFs',()=>{
 const c=createModelCache({entries:2,characters:60}),m={raw:'--'};
 for(const h of ['a','b'])c.keep(h,h,'argus-a6',m);
 c.read('a','a');c.keep('c','c','argus-a6',m);assert.equal(c.read('b','b'),null);
 c.keep('big','big','argus-a6',{raw:'x'.repeat(61)});assert.equal(c.read('big','big'),null);
 c.retain([{documents:[{hash:'c',name:'c'}]}]);assert.equal(c.read('a','a'),null);assert.equal(c.read('c','c').model.raw,'--');
 c.clear();assert.equal(c.read('c','c'),null);
});
