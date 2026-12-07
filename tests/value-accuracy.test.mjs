import test from 'node:test';
import assert from 'node:assert/strict';
import {financialValue,accountingBasis} from '../public/reader/financial-data.js';
import {formatFinancialDisplay} from '../public/reader/display-values.js';
import {statementsFromSections} from '../public/reader/argus-source.js';
for(const raw of ['Nil','NM','NMF','N/M','N/A','—','--'])test(`${raw} retains its source meaning without a currency/percent suffix`,()=>{for(const unit of ['percent','multiple','usdMillions','usdPerShare'])assert.equal(formatFinancialDisplay(raw,unit,true),raw);});
test('existing symbols and financial parentheses are displayed correctly',()=>{assert.equal(formatFinancialDisplay('12.5%','percent'),'12.5%');assert.equal(formatFinancialDisplay('2.0x','multiple'),'2.0x');assert.equal(formatFinancialDisplay('$24.00','usdPerShare'),'$24.00');assert.equal(formatFinancialDisplay('(1,234.50)','usdMillions',true),'($1,234.50)');assert.equal(formatFinancialDisplay('0','percent'),'0%');assert.equal(formatFinancialDisplay('0.00','usdPerShare'),'$0.00');});
test('a non-US currency value is never decorated as USD',()=>{assert.equal(formatFinancialDisplay('25 EUR','usdPerShare'),'25 EUR');assert.equal(formatFinancialDisplay('€25','usdPerShare'),'€25');assert.equal(formatFinancialDisplay('1,234','source'),'1,234');});
test('malformed or decimal-comma text is preserved but not converted into a different number',()=>{for(const value of ['1,2','12,34','1,,234','1234,567']){assert.equal(financialValue(value).status,'unresolved');assert.equal(financialValue(value).value,null);assert.equal(formatFinancialDisplay(value,'usdMillions',true),value);}assert.equal(financialValue('1,234,567.80').value,1234567.8);assert.equal(financialValue('−1,234').value,-1234);});
test('range endpoints preserve their own units and scales',()=>{const r=financialValue('$1B to $2M');assert.equal(r.status,'range');assert.deepEqual(r.range,[1,2]);assert.equal(r.endpoints[0].scale,'billion');assert.equal(r.endpoints[1].scale,'million');assert.equal(r.endpoints[0].unit,'$');assert.equal(r.raw,'$1B to $2M');});
test('explicit row basis takes precedence over a different table basis',()=>{assert.equal(accountingBasis('GAAP EPS','Adjusted results'),'GAAP');assert.equal(accountingBasis('Adjusted EPS','GAAP Data'),'adjusted');assert.equal(accountingBasis('Non-GAAP net income','GAAP Data'),'adjusted');assert.equal(accountingBasis('Core FFO','GAAP Data'),'core');});
test('a sentence with both GAAP and adjusted values is labelled mixed',()=>{const {observations}=statementsFromSections({type:'argus-analyst',sections:[{found:true,title:'Earnings',body:'We estimate GAAP EPS of $1.20 and adjusted EPS of $1.50 in 2040.',page:3}]});assert.equal(observations[0].basis,'mixed (GAAP and adjusted)');assert.ok(observations[0].raw.includes('$1.20'));assert.ok(observations[0].raw.includes('$1.50'));});
test('explicit conflicting units are preserved without adding a misleading second unit',()=>{assert.equal(formatFinancialDisplay('$25','percent'),'$25');assert.equal(formatFinancialDisplay('3%','multiple'),'3%');assert.equal(formatFinancialDisplay('2.0x','usdPerShare'),'2.0x');assert.equal(formatFinancialDisplay('$1B','usdMillions'),'$1B');});
test('unadjusted is never read as adjusted in figures or analyst reasoning',()=>{
 assert.equal(accountingBasis('Unadjusted EPS'),'unadjusted');assert.equal(accountingBasis('Unadjusted GAAP net income'),'GAAP');
 assert.equal(accountingBasis('Non‑GAAP EPS'),'adjusted');assert.equal(accountingBasis('Earnings score'),'not specified');
 const obs=statementsFromSections({type:'argus-analyst',sections:[{found:true,title:'Earnings',body:'We expect unadjusted GAAP earnings of $1.25 for the full year.',page:3}]}).observations;
 assert.equal(obs[0].basis,'GAAP');assert.match(obs[0].raw,/unadjusted GAAP/);
});
test('signed Argus quotes retain their printed sign, while a parenthetical aside is not assigned a sign',()=>{
 const quantity=s=>statementsFromSections({sections:[{found:true,title:'Estimates',body:s}]}).observations[0].quantities[0];
 for(const raw of ['-$1.25','−$1.25','$-1.25']){
  const q=quantity('We estimate earnings of '+raw+' per share for the full year.');
  assert.equal(q.value,-1.25);assert.equal(q.raw,raw+' per share');
 }
 const loss=quantity('The company reported a loss of ($1.25) per share in the quarter.');
 assert.equal(loss.value,-1.25);assert.equal(loss.unit,'per share');assert.equal(loss.raw,'($1.25) per share');
 const aside=quantity('Our earnings estimate for the year ($1.25) is unchanged.');
 assert.equal(aside.raw,'($1.25)');assert.equal(aside.value,null);
 const range=quantity('We estimate net income of -$2.50–-$1.25 million for the year.');
 assert.deepEqual(range.range,[-2.5,-1.25]);assert.equal(range.scale,'million');
});
