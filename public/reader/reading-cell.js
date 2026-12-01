// A second reading direction must use the very same printed value and evidence.
import {periodLabel} from './report-periods.js';

export const specified=v=>v!=null && typeof v!=='boolean' && String(v).trim()!=='' && v!=='not specified' && v!=='unspecified';
export function readCell(td,head) {
  const p=td.dataset.evidence?JSON.parse(td.dataset.evidence):{};
  const prior=p.variant==='prior'||td.classList.contains('revision-prior-column');
  const revision=prior||p.variant==='current'||td.classList.contains('revision-current-column');
  const printed=head?.dataset.printedPeriod || head?.querySelector('.metric-period')?.textContent || head?.textContent?.split(' · ')[0];
  const period=(revision?td.dataset.fiscalYear:p.period) || printed || td.dataset.fiscalYear || 'Period not specified';
  const kind=revision?(prior?'Previous forecast':'Current forecast'):p.kind?periodLabel(p.kind):head?.querySelector('.metric-period-label')?.textContent || (head?.dataset.periodType?periodLabel(head.dataset.periodType):'');
  const displayed=[...td.childNodes].filter(n=>n.nodeType===3||n.nodeName==='MARK').map(n=>n.textContent).join('').trim();
  const ambiguous=p.validation==='review-alignment'||/^Ambiguous/i.test(p.status||'');
  const value=ambiguous?'Review':displayed==='Review'||displayed==='Not captured'?displayed:displayed==='·'?'Not in source row':p.raw!=null?String(p.raw):displayed||'Not captured';
  return {p,period,kind,revision,value,canOpen:!!(td.dataset.sourceType&&td.dataset.sourcePage)};
}
