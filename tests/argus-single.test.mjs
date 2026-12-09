import test from 'node:test';
import assert from 'node:assert/strict';
import {parseArgusDocument} from '../public/reader/argus-parser.js';
import {sourceFacts, statementsFromSections} from '../public/reader/argus-source.js';

test('analyst notes preserve inline, isolated and line-leading bullets without splitting a loss', () => {
  const doc = parseArgusDocument({ type:'argus-analyst', rawText:
    'Argus Analyst Report\nARGUS RATING: HOLD\n• New forecast •\nOperating margin changed by\n-2% year over year.\n• -3% in the earlier period.\nINVESTMENT THESIS\nNotes follow.' });
  assert.deepEqual(doc.notes, ['New forecast', 'Operating margin changed by -2% year over year.', '-3% in the earlier period.']);
});

const updates = body => statementsFromSections({type:'argus-analyst', sections:[{title:'Outlook',found:true,body,page:8}]}).updates;
test('guidance and analyst revisions with the same endpoint retain different sources and priors', () => {
  const facts = updates('Management raised non-GAAP EPS guidance to $8.42 from $8.16. Based on recent trends and management guidance, we are raising our 2042 EPS estimate to $8.42 from $8.08. Our 2043 forecast moves to $9.33 from $9.25.');
  assert.deepEqual(facts.map(f=>[f.label,f.revision,f.sourcePage,f.evidence.quantities.map(q=>q.raw)]),[
    ['management guidance',true,8,['$8.42','$8.16']],
    ['Argus estimate · 2042',true,8,['$8.42','$8.08']],
    ['Argus estimate · 2043',true,8,['$9.33','$9.25']]
  ]);
  assert.equal(facts[0].evidence.basis,'adjusted');
  assert.equal(updates('Our EPS estimate ranges from $2.40 to $2.80 per share.')[0].revision,false);
  assert.deepEqual(facts[1].evidence.quantities[0].origins,['Argus estimate']);
  assert.deepEqual(updates('Based on guidance of $7.20, we raise our estimate to $7.30, above consensus of $7.25.')[0].evidence.origins,
    ['management guidance','Argus estimate','consensus']);
  assert.deepEqual(updates('Following guidance of 15%, we lower our growth estimate to 14%.')[0].evidence.origins,
    ['management guidance','Argus estimate']);
});

function recommendations(colors) {
  const items = [{text:'Eighteen Month Rating',x:80,y:120,width:95,height:10},
    ...['HOLD','BUY','SELL'].map((text,i)=>({text,x:185+24*i,y:120,width:16,height:8}))];
  const rectangles = colors.map((color,i)=>({left:183+24*i,right:203+24*i,top:106,bottom:126,color,alpha:1}));
  return {pages:[{number:7,width:400,items:[{text:'Argus Recommendations',x:78,y:92,width:105,height:12},...items],lines:[{items}],rectangles}]};
}
test('recommendations follow the marked cell, never the first printed alternative or a fixed color', () => {
  const pale = '#dbdadb', active = '#613b53';
  for (const [index,expected] of ['HOLD','BUY','SELL'].entries()) {
    const fills=[pale,pale,pale];fills[index]=active;
    const facts=sourceFacts(recommendations(fills));
    assert.deepEqual(facts.map(f=>[f.metric,f.raw,f.sourcePage,f.sourceBounds.left]),[['Eighteen Month Rating',expected,7,185+24*index]]);
  }
  for(const fills of [[],[pale,pale,pale],[active,active,pale],[active,pale,'#554433'],[pale,pale,'#dcdcdc']]){
    assert.deepEqual(sourceFacts(recommendations(fills)),[]);
  }
  const ambiguous=recommendations([active,pale,pale]);
  ambiguous.pages[0].rectangles.push({...ambiguous.pages[0].rectangles[0]});
  assert.deepEqual(sourceFacts(ambiguous),[]);
});
