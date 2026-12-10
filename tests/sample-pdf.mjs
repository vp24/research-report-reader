// Invented data only. Generate a real PDF with measured positions and a cross-reference table.
// Nothing in this fixture is taken from a licensed report or tied to a real issuer.
export function pdfFromPages(pages){
 const txt=s=>String(s).replace(/[()\\]/g,c=>'\\'+c);
 const objects=['<< /Type /Catalog /Pages 2 0 R >>',
  '<< /Type /Pages /Kids ['+pages.map((_,i)=>(4+i*2)+' 0 R').join(' ')+'] /Count '+pages.length+' >>',
  '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
 pages.forEach((rows,i)=>{
  const content=rows.map(([x,y,s])=>'BT /F1 9 Tf 1 0 0 1 '+x+' '+y+' Tm ('+txt(s)+') Tj ET\n').join('');
  objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents '+(5+i*2)+' 0 R >>','<< /Length '+Buffer.byteLength(content)+' >>\nstream\n'+content+'endstream');
 });
 let file='%PDF-1.4\n';const offsets=[0];
 objects.forEach((obj,i)=>{offsets.push(Buffer.byteLength(file));file+=(i+1)+' 0 obj\n'+obj+'\nendobj\n';});
 const xref=Buffer.byteLength(file);file+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(o=>String(o).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';
 return Buffer.from(file);
}
export const sampleYears=['2034','2035','2036','2037','2038','2039','2040'];
// A compact, original per-quarter chart. Its annual labels and individual bars
// are independent. A missing label must not move the others to another period.
export function chartExample({quarterGap=false,annualGap=false,collision=false,marked=true}={}){
 const x=[171,213,255,321,363,405],quarters=['Q1','Q2','Q3','Q1','Q2','Q3'];
 const q=['10.01','11.02','12.03','(1.40)','0','N/A'];
 return pdfFromPages([[[34,755,'Argus Analyst Report'],[34,731,'Imaginary Tools'],[315,731,'(NYSE: IMTL)'],[34,711,'Report Created May 05, 2042'],
  [34,651,'EPS'],[34,634,'(EUR)'],...q.flatMap((v,i)=>i===1&&(quarterGap||collision)?[]:[[x[i],621-(i%2)*8,v]]),
  ...(collision?[[x[2],603,'71.80']]:[]),[34,587,'Annual'],...(annualGap?[]:[[208,587,'120.50']]),[349,587,'128.00'],...(marked?[[396,587,'Estimate']]:[]),
  [34,568,'FY ends'],...quarters.map((s,i)=>[x[i],568,s]),[34,550,'31 Mar'],[205,550,'2041'],[355,550,'2042']]]);
}
export const sampleRevenue=['11.20','12.30','0','(1.25)','N/A','15.60','17.80'];
const series=(label,values,y)=>[[32,y,label],...values.map((v,i)=>[234+50*i,y,v])];
export function sampleMorningstar(){return pdfFromPages([
 [[32,745,'Morningstar Equity Analyst Report'],[32,717,'Example Instruments (EXIQ)'],[32,690,'Report as of 8 May 2036'],[32,665,'Reporting Currency: EUR'],[32,638,'Business Description'],
 [32,615,'This imaginary company and all amounts exist only for these software tests.'],[32,590,'The next page contains an invented model for testing original document navigation.']],
 [[32,750,'Morningstar Valuation Model Summary'],[32,705,'Financials as of 6 May 2036'],[234,705,'Actual'],[384,705,'Forecast'],
 ...series('Fiscal Year, ends 30 Jun',sampleYears,686),...series('Revenue (EUR Bil)',sampleRevenue,665),...series('Net Income (EUR Bil)',['0.90','0.87','0.79','(0.25)','--','1.02','1.18'],645)]
]);}
export function sampleArgus(type,{date,exchange='NYSE',ticker='EXIQ',title='Example Instruments',target='$1,200.00'}={}) {
 const heads={analyst:'Argus Analyst Report',a6:'ARGUS A6 Report',options:'ARGUS Option Report'};
 const dates={analyst:'May 05, 2036',a6:'May 08, 2036',options:'May 12, 2036'};
 const rows=[[34,753,heads[type]],[34,727,title],[310,727,'('+exchange+': '+ticker+')'],[34,700,'Report Created '+(date||dates[type])],
 [34,670,'This is an invented document generated exclusively for verifying the reader.'],
 [34,650,'Its values serve as software test inputs and do not describe an actual security.']];
 if(type==='analyst')rows.push([34,610,'ARGUS RATING: HOLD'],[34,581,'Market Overview'],[34,555,'Price'],[350,555,'$1,125.50'],[34,531,'Target Price'],[350,531,target]);
 if(type==='a6')rows.push([34,610,'Argus Rating: BUY'],[34,581,'Current Price'],[350,581,'N/A'],[34,555,'Target Price'],[350,555,'$1,320.00']);
 if(type==='options')rows.push([34,610,'Option Strategy Summary'],[34,581,'Strategy Risk Ranking: 10 of 12'],[34,555,'Covered Call'],[34,530,'Sold Call Strike Price'],[350,530,'$1,280.00']);
 return pdfFromPages([rows]);
}

// A model continues on another page. The currency, fiscal cutoff and dates are
// explicit; optional third-page variations test conflicting editions/units.
export function continuedMorningstar({unit='EUR Bil',date='6 May 2036',overlap=false,heading='Financials'}={}){
 const face=[[32,745,'Morningstar Equity Analyst Report'],[32,713,'Invented Bearings (XQTT)'],[32,682,'Report as of 8 May 2036'],[32,655,'Reporting Currency: EUR']];
 const model=(title,asof,ys,nums,section,extra)=>[[32,750,'Morningstar Valuation Model Summary'],[32,705,title+' as of '+asof],[234,705,section],
  ...series('Fiscal Year, ends 30 Jun',ys,686),...series('Revenue ('+extra+')',nums,665),
  ...series('Net Income ('+extra+')',nums.map((_,i)=>String(i+1)),645)];
 return pdfFromPages([face,model('Financials','6 May 2036',['2034','2035'],['11.20','12.30'],'Actual','EUR Bil'),
 model(heading,date,overlap?['2035','2036']:['2036','2037'],['(0.40)','0'],overlap?'Actual':'Forecast',unit),
 [[32,727,'Forecast Revisions as of 6 May 2036'],[253,727,'2036'],[32,710,'Prior data as of 9 Feb 2036'],[231,710,'Current'],[289,710,'Prior'],[32,684,'Revenue (EUR Bil)'],[234,684,'17.30'],[291,684,'19.10']],
 [[32,727,'Forecast Revisions as of 6 May 2036'],[253,727,'2037'],[32,710,'Prior data as of 9 Feb 2036'],[231,710,'Current'],[289,710,'Prior'],[32,684,'Revenue (EUR Bil)'],[234,684,'20.80'],[291,684,'--']]]);
}

// Two source PDFs can legitimately use the same row, period and page for different figures.
export function historyExample(type) {
 const quant=type==='a6',header=quant?'ARGUS A6 Report':'Argus Analyst Report';
 return pdfFromPages([[[32,754,header],[32,725,'Imaginary Ferries'],[305,725,'(NYSE: IMFR)'],
   [32,690,'Report Created '+(quant?'Nov 09, 2042':'Nov 02, 2042')],
   [32,639,'Growth Analysis'],[241,620,'2040'],[322,620,'2041'],[403,620,'2042'],
   [32,597,'Dividend'],[241,597,quant?'0.41':'0.11'],[322,597,quant?'0.42':'0.12'],[403,597,quant?'0.43':'0.13'],
   [32,576,'Adjusted earnings'],[241,576,'(0.52)'],[322,576,'0.00'],[403,576,'1.36']]]);
}

// Printed collisions deliberately share an x coordinate; other columns remain independent.
export function alignmentExample(provider='morningstar',offGrid=false) {
 const xs=[225,306,387,468],years=['2036','2037','2038','2039'];
 const header=(y,labels)=>labels.map((v,i)=>[xs[i],y,v]);
 const values=(y)=>[...header(y,['(4.50)','8.80','0','N/A']),[offGrid?145:xs[1],y-.9,'6.60']];
 if(provider==='argus')return pdfFromPages([[[32,754,'Argus Analyst Report'],[32,728,'Fictional Instruments'],[310,728,'(NYSE: FIXX)'],
   [32,705,'Report Created May 05, 2040'],[32,660,'Growth Analysis'],...header(640,years),[32,615,'Adjusted earnings'],...values(615)]]);
 return pdfFromPages([[[32,751,'Morningstar Equity Analyst Report'],[32,725,'Fictional Instruments (FIXX)'],[32,695,'Report as of 8 May 2036']],
  [[32,752,'Morningstar Valuation Model Summary'],[32,705,'Financials as of 6 May 2036'],[xs[0],705,'Actual'],[xs[2],705,'Forecast'],
   [32,685,'Fiscal Year, ends 30 Jun'],...header(685,years),[32,660,'Revenue (EUR Bil)'],...values(660)],
  [[32,731,'Forecast Revisions as of 6 May 2036'],[251,731,'2038'],[412,731,'2039'],[32,707,'Prior data as of 9 Feb 2036'],
   ...header(707,['Current','Prior','Current','Prior']),[32,681,'Revenue (EUR Bil)'],...values(681)]]);
}

// An invented two-column report. The PDF stream emits a bullet *after* its
// text and puts the sidebar last, before the next page's full-width peer grid.
const byline='Test Author, Equity Analyst, 7 May 2042';
const heading=(y,name)=>[[186,y,name],[268,y,byline]];
export const casePoints=[
  'A new supplier could raise input costs.',
  'Shipping delays could leave stores without enough stock for the holidays.',
  'Units sold may fall by 2.5% in a downturn.'
];
export const morningstarCasePages=[
  [[31,758,'Morningstar Equity Analyst Report | Report as of 8 May 2042'],[31,734,'Sample Parts'],[136,734,'SAMP'],[190,734,'QQQ'],[228,734,'6 May 2042 14:31, UTC'],
   [31,702,'Last Price'],[135,702,'Fair Value Estimate'],[285,702,'Price/FVE'],
   [31,688,'42.00 EUR'],[135,688,'50.00 EUR'],[285,688,'0.84'],
   ...heading(205,'Bulls Say'),[175,186,'u'],[186,186,'Higher factory utilization could improve margins.'],
   ...heading(152,'Bears Say'),[175,133,'u'],[186,133,casePoints[0]],
   [186,115,'Shipping delays could leave stores'],[175,115,'u'],
   [31,681,'Sector Industry'],[31,652,'Industrial parts'],[31,630,'Business Description'],
   [31,608,'A fictional manufacturer of parts used to test column recognition.'],[31,44,'Copyright']],
  [[31,743,'Competitors'],[142,728,'Issuer A'],[256,728,'Issuer B'],[367,728,'Issuer C'],[479,728,'Issuer D'],
   [31,687,'Morningstar Rating'],[142,687,'QQQ 6 May 2042 14:31, UTC'],[256,687,'Q 2 May 2042 08:00, UTC'],
   [367,687,'QQQQQQ 7 May 2042'],[479,687,'N/A'],
   [31,666,'Investment Style'],[142,666,'Mid Value'],[256,666,'Large Value'],[367,666,'Small Blend'],[479,666,'Mid Growth'],
   [186,602,'without enough stock for the holidays.'],[175,586,'u'],[186,586,casePoints[2]],
   ...heading(558,'Economic Moat'),[186,537,'The analyst discusses supply contracts and customer relationships.']],
  [[31,715,'Financials as of 1 Mar 2042'],[310,715,'Actual'],[386,715,'Forecast'],
   [31,698,'Fiscal Year, ends 30 Jun'],[310,698,'2041'],[386,698,'2042'],
   [31,682,'Revenue (EUR Bil)'],[310,682,'8.75'],[386,682,'9.01'],
   [31,624,'Forecast Revisions as of 7 May 2042'],[360,624,'2042'],
   [31,609,'Prior data as of 1 Mar 2042'],[310,609,'Current'],[410,609,'Prior'],
   [31,593,'Revenue (EUR Bil)'],[310,593,'9.01'],[410,593,'8.93'],
   [31,505,'Key Valuation Drivers as of 1 Mar 2042'],[266,505,'Discounted Cash Flow Valuation as of 1 Mar 2042'],
   [503,486,'EUR Bil'],[31,467,'Cost of Equity %'],[214,467,'7.8'],
   [266,467,'Total Firm Value'],[510,467,'48.7'],[266,451,'Projected Diluted Shares'],[510,451,'1.3'],
   [266,435,'Fair Value per Share (EUR)'],[510,435,'37.46']]
];
