import { financialValue } from './financial-data.js';

// Source spelling is retained; display units must never turn NM/Nil/N/A into
// percentages or dollars, nor add a second symbol to an already-labelled value.
export function formatFinancialDisplay(value,unit,compact=false){
 if(value==null||value==='')return '—';
 const text=String(value).trim(),parsed=financialValue(text);
 if(!['number','range'].includes(parsed.status))return text;
 if(unit==='percent')return /%|[$€£¥]|\b[A-Z]{3}\b|(?:x|×)\s*$/i.test(text)?text:`${text}%`;
 if(unit==='multiple')return /%|[$€£¥]|\b[A-Z]{3}\b|(?:x|×)\s*$/i.test(text)?text:`${text}x`;
 if(unit==='usdMillions'||unit==='usdPerShare'){
  if(/[$€£¥%]|\b[A-Z]{3}\b|(?:x|×)\s*$/i.test(text)||parsed.scale)return text;
  const suffix=unit==='usdMillions'&&!compact?'m':'';
  return text.startsWith('(')&&text.endsWith(')')?`($${text.slice(1,-1)}${suffix})`:`$${text}${suffix}`;
 }
 if(unit==='year')return `Year ${text}`;
 return text;
}

// The publisher's star font maps to Q. Translate only dated rating cells,
// leaving tickers, other peer rows and the underlying PDF tokens untouched.
export function peerRatingText(label, period, raw) {
  if (period !== 'peer' || label !== 'Morningstar Rating') return raw;
  const match = /^(Q{1,5}) (\d{1,2} [A-Za-z]{3,9} \d{4}(?: \d{1,2}:\d{2}(?:,? [A-Z]{2,5})?)?)$/.exec(raw);
  if (!match) return raw;
  const count = match[1].length;
  return `${count} ${count === 1 ? 'star' : 'stars'} · ${match[2]}`;
}

// This table prints a shared currency/scale above its values. Show it on
// unlabeled rows, with the extracted share scale reserved for share counts.
export function sourceRowLabel(table, row) {
  if ((table.familyId || table.id) !== 'dcf' || /\bper share\b/i.test(row.label)
      || !/^(?:[A-Z]{3}|shares) (?:Mil|Bil)$/.test(row.unit) || row.label.includes(row.unit)) return row.label;
  return `${row.label} (${row.unit})`;
}
