import {printedBounds} from './cell-evidence.js';
import { compact, keyFor, financialValue, accountingBasis, VALUE_PATTERN, PARSER_VERSION } from './financial-data.js';
import { positionedLines } from './pdf-document.js';

// A recommendation grid prints every possible rating, including the ones
// that are not selected. Require a single highlighted cell in a complete row.
function markedRating(page, label, choices) {
  if (choices.length !== 3 || new Set(choices.map(c => c.text.toUpperCase())).size !== 3) return null;
  const heading = page.items?.some(i => /^Argus Recommendations$/i.test(compact(i.text))
    && i.y < label.y && label.y - i.y < label.height * 10 && i.x <= label.x + label.height && i.x + i.width >= label.x);
  if (!heading) return null;
  const boxes = [];
  for (const item of choices) {
    const x = item.x + item.width / 2, y = item.y - item.height / 2;
    const hits = (page.rectangles || []).filter(b => b.left < x && x < b.right && b.top < y && y < b.bottom
      && b.right - b.left >= item.width - 1 && b.bottom - b.top >= item.height
      && b.right - b.left <= 5 * item.height && b.bottom - b.top <= 4 * item.height);
    if (hits.length !== 1 || hits[0].alpha !== 1 || !/^#[a-f0-9]{6}$/i.test(hits[0].color)) return null;
    const box = hits[0], first = boxes[0];
    if (first && (boxes.at(-1).right > box.left || Math.abs(box.top - first.top) > 1 ||
      Math.abs(box.bottom - first.bottom) > 1 || Math.abs((box.right - box.left) - (first.right - first.left)) > 1)) return null;
    boxes.push(box);
  }
  const colors = boxes.map(b => b.color.toLowerCase());
  const index = colors.findIndex(c => colors.indexOf(c) === colors.lastIndexOf(c));
  if (index < 0 || new Set(colors).size !== 2) return null;
  // A single pale cell next to two colored cells is not a selected rating.
  const rgb = color => color.slice(1).match(/../g).map(v => parseInt(v, 16));
  const common = rgb(colors.find(c => c !== colors[index])), selected = rgb(colors[index]);
  if (Math.max(...common) - Math.min(...common) > 18 || !selected.some((v, i) => common[i] - v >= 48)) return null;
  const active = choices[index], sourceBounds = printedBounds([active]);
  if (!sourceBounds) return null;
  return { metric: compact(label.text), raw: active.text, value: active.text, sourcePage: page.number,
    sourceBounds, sourcePrecision: 'value', layout: 'rating-grid', validation: 'marked-choice' };
}

export function sourceFacts(document) {
  const facts = [];
  for (const page of document.pages || []) for (const line of page.lines) {
    const horizon = line.items.findIndex(i => /\b(?:months?|years?)[ -]+rating\s*:?\s*$/i.test(i.text));
    if (horizon >= 0) {
      const choices = line.items.slice(horizon + 1).filter(i => /^(?:BUY|SELL|HOLD)$/i.test(i.text));
      const selected = markedRating(page, line.items[horizon], choices);
      if (selected) facts.push(selected);
    }
    for (let i = 0; i < line.items.length - 1; i++) {
      if (horizon >= 0 && i >= horizon) break;
      const label = line.items[i], value = line.items[i + 1];
      if (label.text.length > 100 || !/[A-Za-z]/.test(label.text) || /\b(?:Report|Rating Since)\b/i.test(label.text)) continue;
      if (VALUE_PATTERN.test(label.text) || value.x - label.x - label.width < 2 || value.x <= label.x) continue;
      const categorical=i===line.items.length-2&&label.x>=page.width*.5&&label.width<page.width*.35&&value.x>=page.width*.55&&value.x+value.width>=page.width*.85&&value.x-label.x-label.width>label.height*2&&/^[A-Za-z][A-Za-z /&.-]{1,65}$/.test(value.text);
      if (!VALUE_PATTERN.test(value.text) && !/^(?:[$€£¥][\d,.−-]+\s+(?:[BMKT]|billion|million|trillion)|[\d,.]+\s+(?:thousand|million|billion|trillion)|BUY|SELL|HOLD|HIGH|MEDIUM|LOW|OVER\s+WEIGHT|MARKET\s+WEIGHT|UNDER\s+WEIGHT)$/i.test(value.text)&&!categorical) continue;
      const box=printedBounds([value]);
      facts.push({ metric: compact(label.text).replace(/:$/, ''), raw: value.text, value: financialValue(value.text).value,
        sourcePage: page.number, sourceBounds: box, sourcePrecision: box?'value':'page',
        // A number followed by more numeric columns belongs to a series. A
        // scalar summary must not grab its first historical year as a headline.
        layout: line.items[i+2] && VALUE_PATTERN.test(line.items[i+2].text) ? 'series' : 'pair',
        validation: 'label-aligned' });
    }
  }
  return facts;
}

export function sourceIdentity(document) {
  for (const page of document.pages || []) {
    const ticker = page.items.find(i => /^(?:\(?)(?:NASDAQ|NYSE|NAS|NYS|NGS|NMS|ASE|AMEX|OTC|LSE|TSX)\s*:\s*[A-Z][A-Z0-9.-]*\)?$/.test(compact(i.text)));
    if (!ticker) continue;
    const candidates = page.items.filter(i => Math.abs(i.y - ticker.y) < Math.max(ticker.height * 6, page.height * .07)
      && i.x + i.width > ticker.x - page.width * .5 && /[A-Za-z]{3}/.test(i.text)
      && !/Report|Argus|Morningstar|\b(?:NASDAQ|NYSE|NAS|NYS|NGS|NMS|AMEX):/.test(i.text));
    const title = candidates.sort((a, b) => b.height - a.height)[0];
    if (title) {
      const [,exchange,symbol]=compact(ticker.text).match(/([A-Z]+)\s*:\s*([A-Z][A-Z0-9.-]*)/);
      return {title:title.text,ticker:symbol,exchange,sourcePage:page.number};
    }
  }
  return {};
}

export function readScores(document, fallback) {
  const labels = ['Industry', 'Management', 'Safety', 'Financial Strength', 'Growth', 'Value'];
  for (const page of document.pages || []) {
    const heading = page.items.find(i => /Argus A6 Sub.component Scores/i.test(i.text));
    if (!heading) continue;
    return labels.map(label => {
      const anchor = page.items.find(i => i.y > heading.y && i.x >= heading.x && i.text.replace(/\s/g, '').toLowerCase() === label.replace(/\s/g, '').toLowerCase());
      const score = anchor && page.items.filter(i => /^[HML]$/.test(i.text) && i.x < anchor.x && i.x > heading.x - 3 && Math.abs(i.y - anchor.y) < Math.max(8, anchor.height)).sort((a, b) => Math.abs(a.y - anchor.y) - Math.abs(b.y - anchor.y))[0];
      return { label, score: score?.text || null, sourcePage: page.number, validation: score ? 'label-aligned' : 'not-captured' };
    });
  }
  return fallback;
}

// Prose can use parentheses either for a loss or simply for an aside.
const quotedAmount = String.raw`(?:(?:[+−-]\s*)?[$€£¥]\s*|[$€£¥]\s*[+−-]\s*|[+−-]?)(?:\d[\d,]*(?:\.\d+)?|\.\d+)`;
const quotedUnit = String.raw`%|billion|million|trillion|basis points|per share`;
const quotedPattern = new RegExp(`(${quotedAmount})(?:\\s*[–−-]\\s*(${quotedAmount}))?(?:\\s*(${quotedUnit}))?`,'gi');
const closingQuote = new RegExp(`^\\s*\\)(?:\\s+(${quotedUnit}))?`,'i');
const normalizedAmount = s => s.replace(/\s/g,'').replace(/^([$€£¥])([+−-])/,'$2$1');
function readQuantity(sentence,m) {
  const before=sentence.slice(0,m.index),opening=before.match(/\(\s*$/);
  const end=m.index+m[0].length,closing=opening && sentence.slice(end).match(closingQuote);
  const start=closing?opening.index:m.index,stop=closing?end+closing[0].length:end;
  const unit=(m[3] || closing?.[1] || '').toLowerCase();
  const raw=sentence.slice(start,stop), first=normalizedAmount(m[1]);
  const number=first+(m[2]?' to '+normalizedAmount(m[2]):'')+(unit==='%'?'%':'');
  const value={...financialValue(number),raw,...(unit?(/^(?:billion|million|trillion)$/.test(unit)?{scale:unit}:{unit}):{})};
  const loss=/\bloss(?:es)?(?:\s+of)?\s*$/i.test(sentence.slice(0,start));
  if(value.status==='number' && loss)value.value=-Math.abs(value.value);
  else if(closing && !/^[+−-]/.test(first)){
    // A parenthetical target, for example, is not evidence of a negative price.
    value.value=null;value.status='unresolved';delete value.range;delete value.endpoints;
  }
  return {...value,context:sentence.slice(Math.max(0,start-60),stop+65)};
}

function outlookOrigins(sentence) {
  const origins = [];
  // "Based on management guidance, we are raising our ... estimate" attributes
  // the amounts to the analyst. Retain both origins if guidance quotes a value,
  // if there is a second guidance clause, or if the speaker is ambiguous.
  const own = /\bwe\s+(?:are\s+)?(?:rais(?:e|ing)|lower(?:ing)?|revis(?:e|ing)|increas(?:e|ing)|reduc(?:e|ing)|cut(?:ting)?|maintain(?:ing)?)\s+our\b[^.;]{0,80}\b(?:estimates?|forecasts?)\b/i.exec(sentence);
  const context = own && sentence.slice(0, own.index);
  const contextual = context && /^(?:based on|following|given|after|in light of|reflecting)\b.*\bguidance\b.*,\s*$/i.test(context)
    && !/[$€£¥%]|\d[.,]\d|\b(?:million|billion|trillion|basis points|per share|of \d+|to \d+|from \d+)\b/i.test(context);
  const guidanceText = contextual ? sentence.slice(own.index) : sentence;
  if (/\b(?:management|guidance|company expects|company is estimating|is guiding)\b/i.test(guidanceText)) origins.push('management guidance');
  if (/\b(?:our|we)\b[^.]{0,100}\b(?:estimates?|forecasts?|expect|project|look for)\b/i.test(sentence)) origins.push('Argus estimate');
  if (/\bconsensus\b/i.test(sentence)) origins.push('consensus');
  return origins;
}

export function statementsFromSections(report, document = {}) {
  const sections = (report.sections || report.sectorSections || []).filter(s => s.found);
  const observations = [], updates = [];
  for (const section of sections) {
    const flattened = compact(section.body.replace(/([a-z])-\s*\n\s*([a-z])/g, '$1$2'));
    const sentences = flattened.split(/(?<=[.!?])\s+(?=[A-Z•])/);
    let previousPeriod = null;
    for (const sentence of sentences) {
      if (!/\d/.test(sentence) || sentence.length < 25) continue;
      const words = sentence.split(/\s+/);
      // Chart labels and numeric table streams are not analyst reasoning.
      // They are retained in structured tables rather than promoted as prose.
      if (words.filter(w => /[a-z]{2}/.test(w)).length / words.length < .45) continue;
      const periods = [...sentence.matchAll(/\b(?:FY\s*\d{2,4}|[1-4]\s*Q\s*\d{2,4}|Q[1-4]\s*\d{2,4}|\d{4})\b/g)].map(m => compact(m[0]));
      const origins = outlookOrigins(sentence);
      const forward = /\b(?:guidance|estimates?|forecasts?|expect|project|look for|guiding)\b/i.test(sentence);
      const quantities = [...sentence.matchAll(quotedPattern)]
        .map(m => readQuantity(sentence,m))
        .filter(v => /[$€£¥%.]|billion|million|trillion|basis points|per share/i.test(v.raw))
        .map(v => ({...v,period:periods.length===1?periods[0]:null,origins:[...origins],validation:'source-excerpt'}));
      const metric = sentence.match(/\b(?:our|new)\s+(?:(?:FY)?\d{2,4}\s+)?(.{2,65}?)\s+(?:guidance|estimate|forecast)\b/i)?.[1];
      const evidence = { metric: metric || section.title, raw: sentence, quantities, periods, contextPeriod: previousPeriod,
        sourcePage: section.page || null, sourcePages: section.sourcePages || [section.page].filter(Boolean), section: section.title,
        provider: 'Argus', reportType: report.type, reportDate: report.reportDate, sourceFile: report.fileName,
        periodType: forward ? 'forward-looking statement' : 'reported statement', basis: accountingBasis(sentence),
        origins, parserVersion: PARSER_VERSION, validation: 'source-excerpt' };
      const beginning = sentence.split(' ').slice(0, 9).join(' ');
      const foundPage = document.pages?.find(p => compact(p.items.map(i => i.text).join(' ')).includes(beginning));
      if (foundPage) { evidence.sourcePage = foundPage.number; evidence.sourcePages = [foundPage.number]; }
      observations.push(evidence);
      const tableStream = /Market Overview|Key Statistics|Sector Overview|Forecasted Growth|Report Created|Argus Analyst Report|Shares Outstanding.*(?:Price|Dividend|Yield)/i.test(sentence);
      // Promote explicit comparisons in the reading view without changing their source order here.
      const comparison = /\b(?:up from|down from|(?:prior|previous) (?:guidance|estimate|forecast)|to [^;]{1,48} from)\b/i.test(sentence);
      const changed = /\b(?:rais\w*|lower\w*|increas\w*|reduc\w*|cut\w*|revis\w*|mov\w*)\b[^;]*\bfrom [^;]{1,48} to\b/i.test(sentence);
      const revision = quantities.length >= 2 && (comparison || changed);
      if (forward && quantities.length && !tableStream) updates.push({ revision, label: [origins.length ? origins.join(' + ') : 'Source outlook', periods.length === 1 ? periods[0] : null].filter(Boolean).join(' · '),
        value: sentence, comparison: null, sourcePage: evidence.sourcePage, evidence });
      if (periods.length === 1) previousPeriod = periods[0];
    }
  }
  const seen = new Set();
  return { observations, updates: updates.filter(u => { const k = u.value.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; }) };
}

export function discoverOptionTables(document) {
  const tables = [];
  for (const page of document.pages || []) {
    const headings = page.items.filter(i => /^(?:Covered Call|Diagonal Spread) Strategy$/i.test(i.text)).sort((a, b) => a.x - b.x);
    if (headings.length < 2) continue;
    const groups = headings.map((h, index) => {
      const sampleLabels = page.items.filter(i => i.y > h.y && i.y < h.y + page.height * .2 && i.x < h.x + h.width / 2 && i.x > (index ? headings[index - 1].x + headings[index - 1].width : h.x - h.width) && i.text.length < 90 && /[a-z]/.test(i.text) && !VALUE_PATTERN.test(i.text));
      const left = Math.min(h.x, ...sampleLabels.map(i => i.x));
      return { heading: h, left };
    });
    for (let index = 0; index < groups.length; index++) {
      const { heading, left } = groups[index], right = groups[index + 1]?.left || page.width;
      const stop = page.items.find(i => i.y > heading.y && i.x >= left - 2 && /^(?:Option Strategy Comparison|Comparison of)/i.test(i.text));
      const local = positionedLines(page.items, { left: left - 1, right, top: heading.y + 3, bottom: stop?.y || page.height });
      const rows = []; let pending = '';
      for (let i = 0; i < local.length; i++) {
        const line = local[i];
        if (/^(?:Buy Side|Sell Side|Key Metrics)$/i.test(line.text)) { pending = ''; continue; }
        if (/^©|Argus Opinion|More Than|Less Than/.test(line.text)) break;
        const last = line.items.at(-1);
        const valid = VALUE_PATTERN.test(last.text) || /^\d{1,2}\/\d{1,2}\/\d{2,4}$/.test(last.text) || /^[A-Z][A-Z0-9.-]{0,12}$/.test(last.text);
        if ((line.items.length >= 2 || pending) && valid) {
          const label = compact([pending, ...line.items.slice(0, -1).map(i => i.text)].filter(Boolean).join(' '));
          const next = local[i + 1];
          const wrap = pending && next && next.items.length === 1 && next.items[0].x < last.x && next.y - line.y < 12 && !VALUE_PATTERN.test(next.text);
          rows.push({ key: keyFor(label + (wrap ? ` ${next.text}` : '')), label: label + (wrap ? ` ${next.text}` : ''), values: [last.text], cellBounds: [printedBounds([last])], sourcePage: page.number });
          if (wrap) i++;
          pending = '';
        } else if (line.items.length === 1 && line.text.length < 75) pending = line.text;
      }
      tables.push({ id: `options-${keyFor(heading.text)}`, title: heading.text, columns: ['Source value'], columnMeta: [{ label: 'Source value', period: 'option scenario' }], rows, sourcePage: page.number, found: rows.length > 0 });
    }
  }
  return tables;
}
