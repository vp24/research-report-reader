import {fileSelectionProblem,readLocalPdf} from './start-screen.js';
import {pdfHash} from './session-api.js';
import {createModelCache,planArgusIntake,sourceQuote} from './session-reading.js';
import {createRelatedArgusDialog} from './related-argus.js';
import {installMetricReader,installReadingBack} from './metric-reader.js';
import {installPeriodReader} from './period-reader.js';
import {quotedValue} from './quoted-value.js';
import {addYearFocus,tagYear} from './year-focus.js';
import {groupColumns,columnIdentity,periodLabel,unitLabel} from './report-periods.js';
import { createSourceViewer } from "./source-viewer.js";
import { createReportFinder, installSectionNavigation } from "./report-navigation.js";
import { installTableNavigation } from "./reading-tools.js";
import { createArgusImporter } from "./argus-import.js";
import { extractPdfDocument, missingPageNote, pdfOpenMessage } from "./pdf-document.js";
import { financialValue } from './financial-data.js';
import {formatFinancialDisplay,peerRatingText,sourceRowLabel} from './display-values.js';
import * as pdfjsLib from "./vendor/pdf.min.mjs";
import {
  FACT_DEFINITIONS,
  SECTION_DEFINITIONS,
  analyzeReport,
  buildPlainTextSummary,
  mergePreferences
} from "./parser.js";
import { parseArgusDocument, combineParsedArgusReports, buildArgusPlainTextSummary, detectResearchDocument } from "./argus-parser.js";
import { renderArgusReport } from "./argus-results.js";

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL("./vendor/pdf.worker.min.mjs", import.meta.url).toString();

const refs = {
  openPdf: document.querySelector("#open-pdf"),
  sidebarOpenMorningstar: document.querySelector("#sidebar-morningstar-file"),
  sidebarOpenArgus: document.querySelector("#sidebar-open-argus"),
  fileInput: document.querySelector("#pdf-file"),
  providerDialog: document.querySelector("#provider-dialog"),
  chooseMorningstar: document.querySelector("#dialog-morningstar-file"),
  chooseArgus: document.querySelector("#choose-argus"),
  dropOverlay: document.querySelector("#drop-overlay"),
  librarySearch: document.querySelector("#library-search"),
  libraryProviderFilter: document.querySelector("#library-provider-filter"),
  reportLibrary: document.querySelector("#report-library"),
  libraryEmpty: document.querySelector("#library-empty"),
  reportCount: document.querySelector("#report-count"),
  workspace: document.querySelector("#workspace"),
  workspaceContext: document.querySelector("#workspace-context"),
  workspaceTitle: document.querySelector("#workspace-title"),
  statusPill: document.querySelector("#status-pill"),
  reportMenu: document.querySelector("#report-menu"),
  copySummary: document.querySelector("#copy-summary"),
  saveSummary: document.querySelector("#save-summary"),
  removeCurrentReport: document.querySelector("#remove-current-report"),
  emptyState: document.querySelector("#empty-state"),
  reportView: document.querySelector("#report-view"),
  argusReportView: document.querySelector("#argus-report-view"),
  providerBadge: document.querySelector("#provider-badge"),
  tickerMark: document.querySelector("#ticker-mark"),
  reportTitle: document.querySelector("#report-title"),
  reportMeta: document.querySelector("#report-meta"),
  starRating: document.querySelector("#star-rating"),
  heroPrice: document.querySelector("#hero-price"),
  heroFairValue: document.querySelector("#hero-fair-value"),
  heroPriceFve: document.querySelector("#hero-price-fve"),
  heroMoat: document.querySelector("#hero-moat"),
  heroMoatTrend: document.querySelector("#hero-moat-trend"),
  forecastDescription: document.querySelector("#forecast-description"),
  priorityCoverage: document.querySelector("#priority-coverage"),
  priorityGrid: document.querySelector("#priority-grid"),
  factsGrid: document.querySelector("#facts-grid"),
  sectionsList: document.querySelector("#sections-list"),
  sourceSection: document.querySelector("#source-section"),
  historyToggle: document.querySelector("#history-toggle"),
  tableTabs: document.querySelector("#table-tabs"),
  sourceTableHost: document.querySelector("#source-table-host"),
  qualityScore: document.querySelector("#quality-score"),
  qualityDetail: document.querySelector("#quality-detail"),
  toast: document.querySelector("#toast")
};

const sourceViewer = createSourceViewer(pdfjsLib, document.getElementById('source-viewer'));
const metricReader = installMetricReader(document, openEvidence);
const periodReader = installPeriodReader(document, openEvidence,()=>refs.workspaceTitle.textContent);
const relatedArgus=createRelatedArgusDialog(document);
installReadingBack(window, [relatedArgus.dialog,metricReader.dialog,periodReader.dialog,document.getElementById('source-viewer')]);
const reportFinder = createReportFinder(refs.workspace, () => currentMode === 'argus' ? refs.argusReportView : refs.reportView);
installSectionNavigation(refs.workspace);

const preferences = mergePreferences({ showHistorical: true, showMissing: true });
const factOrder = ["uncertainty", "capitalAllocation", "financialHealth", "marketCap", "equityStyleBox", "analyst"];
const sectionOrder = [
  "analystNote",
  "valuation",
  "risk",
  "bulls",
  "bears",
  "businessStrategy",
  "economicMoat",
  "capitalAllocation",
  "companyProfile"
];
const sourceTableLabels = {
  financials: "Financials",
  margins: "Margins",
  growth: "Growth",
  valuation: "Valuation",
  profitability: "Profitability",
  leverage: "Leverage",
  forecastRevisions: "Revisions"
};

let currentReport = null;
let currentArgusBundle = null;
let currentMode = null;
let currentRecord = null;
let sourceDocuments = [];
let currentFileName = "";
let savedReports = [];
let activeLibraryProvider = "all";
let activeTableId = "";
let showHistorical = true;
let toastTimer = null;
let dragDepth = 0;
let operationBusy = false;
let sessionVersion = 0;
// View state lives with this tab's session. A new report always opens with all years.
const readingPlaces = new Map();
const readingRoot = () => currentMode === 'argus' ? refs.argusReportView : refs.reportView;
function detailsKey(item) {
  const section = item.closest('section[id]');
  return item.id || (section?.id || '') + ':' + (item.querySelector(':scope > summary')?.textContent.trim() || '');
}
function rememberReadingPlace() {
  if (!currentRecord?.id || !currentMode) return;
  const root = readingRoot(), ws = refs.workspace, edge = ws.getBoundingClientRect().top;
  const anchor = Array.from(root.children).filter(el => el.id && !el.hidden && el.getBoundingClientRect().height > 0)
    .findLast(el => el.getBoundingClientRect().top <= edge + 100);
  const sections = Array.from(root.querySelectorAll('details')).filter(el => !el.classList.contains('action-menu'));
  const scrolls = new Map();
  for (const table of root.querySelectorAll('table[data-series-group]')) {
    const region=table.parentElement;
    if (region.clientWidth && !region.dataset.focusYear) scrolls.set(table.dataset.seriesGroup,region.scrollLeft);
  }
  readingPlaces.set(currentRecord.id, {top:ws.scrollTop, anchor:anchor?.id, offset:anchor && anchor.getBoundingClientRect().top-edge,
    year:root.querySelector('.year-focus-control select')?.value, showHistorical, activeTableId, scrolls,
    details:new Map(sections.map(el => [detailsKey(el),el.open]))});
}
function restoreReadingPlace() {
  const id=currentRecord?.id, place=readingPlaces.get(id), root=readingRoot(), ws=refs.workspace;
  if (!place) { ws.scrollTo({top:0,left:0,behavior:'instant'}); return; }
  const select=root.querySelector('.year-focus-control select');
  if (place.year && select && Array.from(select.options).some(o => o.value===place.year)) {
    select.value=place.year;select.dispatchEvent(new Event('change'));
  }
  for (const item of root.querySelectorAll('details')) {
    const key=detailsKey(item);if(place.details.has(key))item.open=place.details.get(key);
  }
  const tables = Array.from(root.querySelectorAll('table[data-series-group]')).filter(t=>place.scrolls.has(t.dataset.seriesGroup));
  tables.forEach(t=>t.parentElement.setAttribute('data-restored-position',''));
  const restore = () => {
    if (currentRecord?.id!==id || root.hidden) return;
    tables.forEach(t=>{if(!t.parentElement.dataset.focusYear)t.parentElement.scrollLeft=place.scrolls.get(t.dataset.seriesGroup);});
    const anchor=place.anchor && document.getElementById(place.anchor);
    const top=anchor && root.contains(anchor) ? ws.scrollTop + anchor.getBoundingClientRect().top-ws.getBoundingClientRect().top-place.offset : place.top;
    ws.scrollTo({top,left:0,behavior:'instant'});
  };
  restore();
  // Overflow controls are sized in the next frame; use the final section geometry.
  if (window.requestAnimationFrame) window.requestAnimationFrame(restore);
}

function clear(node) {
  node.replaceChildren();
}

function make(tag, className = "", text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function showToast(message) {
  clearTimeout(toastTimer);
  refs.toast.textContent = message;
  refs.toast.hidden = false;
  toastTimer = setTimeout(() => {
    refs.toast.hidden = true;
  }, 2600);
}

function showError(message) {
  const box = document.getElementById('operation-error');
  box.querySelector('span').textContent = message;
  box.hidden = false;
}

async function runReportOperation(task) {
  if (operationBusy) return false;
  operationBusy = true;
  document.getElementById('operation-error').hidden = true;
  setLoadingDisabled(true);
  try { return await task(); } catch (error) { showError(error.message || 'The operation could not be completed.'); return false; } finally { operationBusy = false; setLoadingDisabled(false); }
}

function renderOriginalPdfActions(documents) {
  sourceDocuments = documents;
  const host = document.getElementById('original-pdf-actions');
  clear(host);
  if (!currentRecord || !window.desktopApi?.openOriginalPdf) return;
  const recordId = currentRecord.id;
  const names = { 'morningstar': 'Morningstar', 'argus-analyst': 'Argus Analyst', 'argus-a6': 'Argus A6', 'argus-options': 'Argus Options' };
  if (documents.length < 3 && documents.every(d => String(d.type).startsWith('argus-'))) {
    const launch = () => { if (operationBusy) return; refs.reportMenu.open=false; argusImporter.show(documents, recordId); };
    const button = make('button', 'add-argus-sources', 'Combine PDFs');
    button.type='button';button.id='add-argus-sources';button.onclick=launch;
    button.title='Add another Argus PDF for this company';button.setAttribute('aria-label','Combine PDFs: '+button.title);
    const heading=refs.argusReportView.querySelector('.argus-source-set-heading');
    if (heading) heading.append(button);
    const menuButton=make('button', '', 'Add another Argus PDF…');
    menuButton.type='button';menuButton.onclick=launch;host.append(menuButton);
  }
  documents.forEach((source, index) => {
    const button = make('button', '', `Open ${names[source.type] || source.name} PDF`);
    button.type = 'button';
    button.title = source.name;
    button.dataset.sourceType = source.type;
    button.dataset.sourcePage = "1";

    host.append(button);
  });
}

function sourcePdfButton(page = null) {
  const button = make('button', 'source-pdf-button', page ? `Source PDF · p. ${page}` : 'Source PDF');
  button.type = 'button';
  button.dataset.sourceType = 'morningstar';
  if (page) button.dataset.sourcePage = String(page);
  button.title = page ? `View original PDF at page ${page}` : 'Open original PDF';
  return button;
}

refs.workspace.addEventListener('click', async event => {
  const button = event.target.closest('[data-source-type]');
  if (!button) return;
  event.preventDefault(); // A source button inside a summary must not collapse the section.
  openEvidence(button);
});
function openEvidence(button) {
  if (operationBusy || !currentRecord || !window.desktopApi?.openOriginalPdf) return;
  const index = sourceDocuments.findIndex(source => source.type === button.dataset.sourceType);
  if (index < 0) { showError('The matching source PDF is unavailable. Reopen this session report.'); return; }
  refs.reportMenu.open = false;
  const recordId = currentRecord.id;
  const evidence=button.dataset.evidence ? JSON.parse(button.dataset.evidence) : null;
  if (evidence?.kind === 'peer') {
    const display = peerRatingText(evidence.metric,evidence.kind,evidence.raw);
    if (display !== evidence.raw) {
      evidence.raw = display;
      evidence.status = 'Star symbols and timestamp from the peer table';
    }
  }
  sourceViewer.open(sourceDocuments, index, Number(button.dataset.sourcePage) || 1, (selectedIndex, page) => window.desktopApi.openOriginalPdf({id:recordId,index:selectedIndex,sourceType:sourceDocuments[selectedIndex]?.type,page}), evidence);
}
refs.workspace.addEventListener('keydown',event=>{if((event.key==='Enter'||event.key===' ')&&event.target.matches('td[data-source-type]')){event.preventDefault();event.target.click();}});
installTableNavigation(refs.workspace);

function setStatus(message, tone = "ready") {
  refs.statusPill.textContent = message;
  refs.statusPill.className = `status-pill ${tone}`;
  refs.statusPill.hidden = message === "Ready";
  if(!refs.emptyState.hidden&&(tone==="busy"||document.getElementById("drop-zone").getAttribute("aria-busy")!=="true"))
    document.getElementById("start-progress").textContent=tone==="busy"?message:"";
}

function titleWithTicker(report) {
  return report.ticker ? `${report.title} (${report.ticker})` : report.title;
}

function cleanFileTitle(name = "Research report") {
  return String(name).replace(/\.pdf$/i, "").trim() || "Research report";
}

function safeFileBase(value = "Morningstar-summary") {
  return String(value)
    .replace(/[^a-z0-9]+/gi, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64) || "Morningstar-summary";
}

function byteView(bytes) {
  if (bytes instanceof Uint8Array) return bytes;
  if (Array.isArray(bytes)) return new Uint8Array(bytes);
  if (bytes?.data && Array.isArray(bytes.data)) return new Uint8Array(bytes.data);
  if (bytes instanceof ArrayBuffer) return new Uint8Array(bytes);
  return new Uint8Array(bytes || []);
}

function isolatedArrayBuffer(bytes) {
  const view = byteView(bytes);
  return view.buffer.slice(view.byteOffset, view.byteOffset + view.byteLength);
}

function reportMetadata(report) {
  return {
    title: report.title,
    ticker: report.ticker,
    provider: report.provider,
    reportDate: report.facts.reportDate,
    modelAsOf: report.forecastModel?.asOf,
    currentPrice: report.facts.currentPrice,
    fairValue: report.facts.fairValue,
    priceFairValue: report.facts.priceFairValue,
    economicMoat: report.facts.economicMoat,
    starRating: report.facts.starRating,
    analyst: report.facts.analyst
  };
}

function argusMetadata(bundle) {
  const latestDate = bundle.reports
    .map((report) => report.reportDate)
    .filter(Boolean)
    .sort((a, b) => (Date.parse(b) || 0) - (Date.parse(a) || 0))[0] || "";
  return {
    title: bundle.title,
    ticker: bundle.ticker,
    provider: "Argus",
    reportDate: latestDate,
    exchange: bundle.reports.find(r=>r.exchange)?.exchange || "",
    currentPrice: bundle.latestPrice || "",
    ...sourceQuote(bundle),
    analyst: bundle.analyst?.analyst || "",
    reportKinds: bundle.reports.map((report) => report.label).join(", "),
    reportCount: String(bundle.reports.length)
  };
}

function displayRecordName(record) {
  if (record.title && record.ticker) return `${record.title} (${record.ticker})`;
  return record.title || cleanFileTitle(record.fileName);
}

function libraryAvatar(record) {
  if (record.ticker) return record.ticker.slice(0, 4).toUpperCase();
  const words = displayRecordName(record).split(/\s+/).filter(Boolean);
  return words.slice(0, 2).map((word) => word[0]).join("").toUpperCase() || "PDF";
}

function libraryMeta(record) {
  if (record.unavailable) return "PDF unavailable—add the original again";
  const parts = [];
  const provider = String(record.provider || "").toLowerCase();
  if (provider === "argus") {
    const quote=[record.rating,record.targetPrice && `Target ${record.targetPrice}`].filter(Boolean).join(' · ');
    if(quote)parts.push([record.quoteSource,quote].filter(Boolean).join(': '));
    if(record.quoteDate)parts.push(record.quoteDate);
    if (record.reportCount) parts.push(`${record.reportCount} source${record.reportCount === "1" ? "" : "s"}`);
    if (!quote && record.reportDate) parts.push(record.reportDate);
  } else {
    if (record.reportDate) parts.push(record.reportDate);
    if (record.fairValue) parts.push(`FVE ${record.fairValue}`);
  }
  if (!parts.length && record.importedAt) {
    const date = new Date(record.importedAt);
    if (!Number.isNaN(date.getTime())) parts.push(`Added ${date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}`);
  }
  return parts.join(" · ") || "Session PDF";
}

function renderLibrary() {
  clear(refs.reportLibrary);
  refs.reportCount.textContent = String(savedReports.length);
  const query = refs.librarySearch.value.trim().toLowerCase();
  const visible = savedReports.filter((record) => {
    const provider = String(record.provider || "Morningstar").toLowerCase();
    if (activeLibraryProvider !== "all" && provider !== activeLibraryProvider) return false;
    const haystack = [record.title, record.ticker, record.fileName, record.reportDate, record.provider].filter(Boolean).join(" ").toLowerCase();
    return !query || haystack.includes(query);
  });

  const emptyTitle = refs.libraryEmpty.querySelector("strong");
  const emptyCopy = refs.libraryEmpty.querySelector("span");
  refs.libraryEmpty.hidden = visible.length > 0;
  if (!visible.length && savedReports.length) {
    emptyTitle.textContent = "No matching reports";
    emptyCopy.textContent = activeLibraryProvider === "all"
      ? "Try a company name, ticker, or clear the search."
      : `No ${activeLibraryProvider === "argus" ? "Argus" : "Morningstar"} reports match this view.`;
  } else {
    emptyTitle.textContent = "No reports open";
    emptyCopy.textContent = "Add a Morningstar or Argus PDF to start reading.";
  }

  visible.forEach((record) => {
    const item = make("article", `library-item ${currentRecord?.id === record.id ? "active" : ""}`);
    item.dataset.reportId = record.id;
    item.tabIndex = 0;
    item.setAttribute("role", "button");
    item.setAttribute("aria-label", `Open ${displayRecordName(record)}`);

    const avatar = make("span", "library-avatar", libraryAvatar(record));
    const copy = make("span", "library-item-copy");
    const titleRow = make("span", "library-item-title-row");
    titleRow.append(make("span", "library-item-title", displayRecordName(record)));
    if (record.provider) titleRow.append(make("span", `library-provider-tag ${String(record.provider).toLowerCase() === "argus" ? "is-argus" : "is-morningstar"}`, record.provider));
    copy.append(titleRow, make("span", "library-item-meta", libraryMeta(record)));
    item.title=[displayRecordName(record),libraryMeta(record)].filter(Boolean).join(' · ');
    const remove = make("button", "library-remove");
    remove.type = "button";
    remove.dataset.removeReportId = record.id;
    remove.setAttribute("aria-label", `Remove ${displayRecordName(record)}`);
    remove.innerHTML = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M6.5 7v8M10 7v8M13.5 7v8M4 4.5h12M8 4.5V3h4v1.5M5 4.5l.7 12h8.6l.7-12"></path></svg>';
    item.append(avatar, copy, remove);
    refs.reportLibrary.append(item);
  });
}

async function refreshLibrary() {
  if (!window.desktopApi?.listReports) return;
  savedReports = await window.desktopApi.listReports();
  if (currentRecord) {
    currentRecord = savedReports.find((record) => record.id === currentRecord.id) || currentRecord;
  }
  renderLibrary();
}

function showEmptyState() {
  sourceViewer.close(); metricReader.close(); periodReader.close(); reportFinder.reset();
  sourceDocuments = [];
  document.getElementById("find-report").hidden = true;
  currentReport = null;
  currentArgusBundle = null;
  currentMode = null;
  currentRecord = null;
  currentFileName = "";
  const returned=setScreen("start");
  if(returned)document.getElementById("start-guide").open=false;
  refs.reportView.hidden = true;
  refs.argusReportView.hidden = true;
  refs.reportMenu.hidden = true;
  refs.reportMenu.open = false;
  refs.workspaceContext.textContent = "Report reader";
  displayPhoneTicker('');
  refs.workspaceTitle.textContent = "Research Report Reader";
  setStatus("Ready");
  renderLibrary();
  document.dispatchEvent(new CustomEvent("reader:reset"));
  refs.workspace.scrollTo({ top: 0, left: 0 });
  if(returned)document.getElementById("start-files").focus({preventScroll:true});
}

function displayPhoneTicker(ticker) {
  const mark=document.getElementById('phone-report-ticker');
  mark.textContent=ticker || '';mark.hidden=!ticker;
}

function renderStars(value) {
  clear(refs.starRating);
  const count = Number(String(value || "").match(/[1-5]/)?.[0]) || 0;
  for (let index = 1; index <= 5; index += 1) {
    refs.starRating.append(make("span", index <= count ? "filled" : "", "★"));
  }
  refs.starRating.setAttribute("aria-label", count ? `${count} out of 5 stars` : "Rating unavailable");
}

function displayFactValue(report, definition) {
  const value = report.facts[definition.id];
  if (definition.id === "economicMoat" && value === "None") return "None (no moat)";
  if (value) return value;
  const notProvided = report.completeness.notProvidedFacts?.some((item) => item.id === definition.id);
  if (notProvided) return "Not provided in source";
  return "Not captured—check source";
}

function formatModelValue(value, unit, compact = false) {
  return formatFinancialDisplay(value,unit,compact);
}

function importantMetricsList(important) {
  return [
    ...(important?.groups || []).flatMap((group) => group.metrics || []),
    ...(important?.revisions?.metrics || [])
  ];
}

function highlightedSourceRows(important) {
  const rowsByTable = new Map();
  importantMetricsList(important).forEach((metric) => {
    for(const part of metric.sources || [{tableId:metric.sourceTableId,rowKey:metric.sourceRowKey}]){
      if(!part.tableId||!part.rowKey)continue;
      if(!rowsByTable.has(part.tableId))rowsByTable.set(part.tableId,new Set());
      rowsByTable.get(part.tableId).add(part.rowKey);
    }
  });
  return rowsByTable;
}

function sourceTables(report) {
  const model = report.forecastModel || {};
  return [...(model.tables || []), ...(model.supplementalTables || [])];
}

function defaultSourceTableId(report) {
  const tables = sourceTables(report);
  const markedRows = highlightedSourceRows(report.forecastModel?.importantMetrics);
  return tables.reduce((best, table) => {
    const keyRowCount = markedRows.get(table.id)?.size || 0;
    if (!best || keyRowCount > best.keyRowCount) return { id: table.id, keyRowCount };
    return best;
  }, null)?.id || tables[0]?.id || "";
}

function orderedImportantGroups(important) {
  const order = ["earnings", "performance", "margins", "growth", "valuation", "leverage"];
  return [...(important?.groups || [])].sort((left, right) => order.indexOf(left.id) - order.indexOf(right.id));
}

function appendSourceJump(target, tableIds) {
  const uniqueTableIds = [...new Set(tableIds.filter(Boolean))];
  if (!uniqueTableIds.length) return;

  const footer = make("footer", "source-jump-row");
  footer.append(make("span", "", "Source table"));
  uniqueTableIds.forEach((tableId) => {
    const part=sourceTables(currentReport || {}).find(t=>t.id===tableId);
    const button = make("button", "tiny-link-button", part?.instanceLabel || sourceTableLabels[tableId] || part?.title || tableId);
    button.type = "button";
    button.dataset.openTable = tableId;
    footer.append(button);
  });
  target.append(footer);
}

function columnClasses(column, index, columns) {
  const classes = ["metric-data-column", `${column.period || "summary"}-column`];
  if (column.period === "forecast" && columns[index - 1]?.period !== "forecast") classes.push("forecast-start");
  return classes.join(" ");
}

function periodHeader(column, index, columns) {
  const header = make("th", `metric-period-header ${columnClasses(column, index, columns)}`);
  header.scope = "col";tagYear(header,column.year);header.dataset.printedPeriod=column.label||'';header.dataset.periodType=column.period || "";
  header.append(
    make("span", "metric-period", column.label || "—"),
    make("small", "metric-period-label", periodLabel(column.period))
  );
  return header;
}

function describeMetricRow(row,metric){
  row.dataset.seriesLabel=metric.label;
  if(metric.contextNote)row.dataset.seriesContext=metric.contextNote;
  if(metric.modelDate)row.dataset.seriesDate=metric.modelDate;
  if(metric.fiscalEnd)row.dataset.seriesFiscalEnd=metric.fiscalEnd;
  if(metric.sourcePages?.length)row.dataset.seriesPages=metric.sourcePages.join(', ');
  if(metric.conflicting)row.dataset.seriesConflict='true';
}
function appendMetricUnit(label, metric) {
  const unit=unitLabel(metric);
  if(unit)label.append(make('small','metric-unit',unit));
  if(metric.contextNote)label.append(make('small','metric-context',metric.contextNote));
}

function attachEvidence(cell,evidence){
  const parsed=financialValue(evidence.raw),states={'source-missing':'The report prints a dash or N/A','not-captured':'No value extracted; verify the original','not-meaningful':'Not meaningful (as reported)','nil':'Nil (as reported)','unresolved':'Unresolved format; preserved as printed','number':'Numeric format recognized; check the original','range':'Range preserved; check the original'};
  const status=evidence.validation==='review-alignment'?'Could not match this figure to its printed column':states[parsed.status] || parsed.status;
  cell.dataset.evidence=JSON.stringify({...evidence,status});
  if(!evidence.sourcePage)return cell;
  cell.tabIndex=0;cell.setAttribute('role','button');cell.setAttribute('aria-label',`${evidence.metric}, ${evidence.period}: ${cell.textContent}. View source.`);
  cell.dataset.sourceType='morningstar';cell.dataset.sourcePage=evidence.sourcePage;
  return cell;
}

function renderMetricGroup(group,report) {
  const section = make("section", `key-metric-group key-group-${group.id}`);
  const columns = groupColumns(group);
  const heading = make("div", "key-group-heading");
  const copy = make("span", "key-group-copy");
  copy.append(
    make("strong", "", group.title),
    make("small", "", group.description || "Selected report fields")
  );
  heading.append(copy, make("span", "key-group-count", `${group.metrics.length} ${group.metrics.length === 1 ? "field" : "fields"}`));
  const pages = [...new Set(group.metrics.flatMap(m=>m.sourcePages || [m.sourcePage]).filter(Boolean))];
  for(const page of pages)heading.append(sourcePdfButton(page));
  section.append(heading);

  const scroll = make("div", "key-metrics-table-scroll");
  scroll.tabIndex = 0;
  scroll.setAttribute("role", "region");
  scroll.setAttribute("aria-label", `${group.title}: scroll horizontally for all years`);
  const table = make("table", "compact-model-table key-metrics-table");
  table.dataset.seriesGroup=group.title;table.dataset.seriesSource="Morningstar";if(report.reportDate)table.dataset.seriesReportDate=report.reportDate;
  table.style.setProperty("--period-count", String(columns.length));
  const thead = document.createElement("thead");
  const headerRow = document.createElement("tr");
  const metricHeader = make("th", "metric-name-header", "Metric");
  metricHeader.scope = "col";
  headerRow.append(metricHeader);
  columns.forEach((column, index) => headerRow.append(periodHeader(column, index, columns)));
  thead.append(headerRow);
  table.append(thead);

  const tbody = document.createElement("tbody");
  group.metrics.forEach((metric) => {
    const row = make("tr", "key-metric-row");
    describeMetricRow(row,metric);
    const label = make("th", "metric-name-cell", metric.label);
    appendMetricUnit(label, metric);
    label.scope = "row";
    row.append(label);
    const points = new Map((metric.series || []).map(point => [columnIdentity(point), point]));
    columns.forEach((column, index) => {
      const point = points.get(columnIdentity(column));
      const value = !point ? '·' : point.validation==='review-alignment' ? 'Review' : point.value==null ? 'Not captured' : formatModelValue(point.value, metric.unit, true);
      const cell=make("td", `${columnClasses(column, index, columns)}${value === "—" ? " missing-value" : ""}`, value);
      tagYear(cell,column.year);
      if (!point) cell.setAttribute("aria-label","This period is not in the source row");
      if(point)attachEvidence(cell,{metric:point.sourceLabel || metric.label,tableId:point.sourceTableId,section:point.sourceSection,reportDate:report.reportDate,period:column.label,kind:column.period,raw:point.value,sourcePage:point.sourcePage,sourceBounds:point.sourceBounds,sourcePrecision:point.sourcePrecision,validation:point.validation,basis:point.basis||metric.basis,estimateSource:point.estimateSource,unit:metric.sourceUnit || {usdMillions:'USD millions',usdPerShare:'USD per share',percent:'%',multiple:'×'}[metric.unit] || metric.unit,modelDate:point.modelDate});
      row.append(cell);
    });
    tbody.append(row);
  });
  table.append(tbody);
  scroll.append(table);
  section.append(scroll);
  return section;
}

function renderRevisionTable(revisions,report) {
  const table = make("table", "compact-model-table revision-table");
  table.dataset.seriesGroup="Forecast revisions";table.dataset.seriesSource="Morningstar";if(report.reportDate)table.dataset.seriesReportDate=report.reportDate;
  const years = [...new Set(revisions.metrics.flatMap((metric) => metric.pairs.map((pair) => pair.year)))];
  table.style.setProperty("--revision-year-count", String(years.length));
  const thead = document.createElement("thead");
  const yearRow = document.createElement("tr");
  const metricHeader = make("th", "revision-metric-column", "Metric");
  metricHeader.scope = "col";
  metricHeader.rowSpan = 2;
  yearRow.append(metricHeader);
  years.forEach((year, index) => {
    const header = make("th", `revision-year-group${index ? "" : " revision-first-year"}`, year);
    header.colSpan = 2;tagYear(header,year);header.dataset.printedPeriod=year;
    header.scope = "colgroup";
    yearRow.append(header);
  });
  const variantRow = document.createElement("tr");
  years.forEach((year, index) => {
    variantRow.append(
      tagYear(make("th", `revision-current-column${index ? "" : " revision-first-year"}`, "Current"),year),
      tagYear(make("th", "revision-prior-column", "Previous"),year)
    );
  });
  thead.append(yearRow, variantRow);
  table.append(thead);

  const tbody = document.createElement("tbody");
  revisions.metrics.forEach((metric) => {
    const row = document.createElement("tr");
    describeMetricRow(row,metric);
    const label = make("th", "revision-metric-column", metric.label);
    appendMetricUnit(label, metric);
    label.scope = "row";
    row.append(label);
    const pairs = new Map(metric.pairs.map((pair) => [pair.year, pair]));
    years.forEach((year, index) => {
      const pair=pairs.get(year),proof=metric.pairSources?.[year] || {};
      for(const variant of ['current','prior']){
        const validation=proof[variant]?.validation || proof.validation || metric.validation;
        const value=!pair?'·':validation==='review-alignment'?'Review':pair[variant]==null?'Not captured':formatModelValue(pair[variant],metric.unit,true);
        const cell=tagYear(make('td',variant==='current'?`revision-current-column${index?'':' revision-first-year'}`:'revision-prior-column muted-cell',value),year);
        if(pair)attachEvidence(cell,{metric:metric.sourceLabel || metric.label,tableId:proof.sourceTableId,section:proof.sourceSection,reportDate:report.reportDate,period:`${year} ${variant}`,variant,kind:'forecast revision',raw:pair[variant],sourcePage:proof.page || metric.sourcePage,sourceBounds:proof[variant]?.sourceBounds || proof.bounds || metric.sourceBounds,sourcePrecision:proof[variant]?.sourcePrecision || 'row',validation,basis:metric.basis,unit:metric.sourceUnit || metric.unit,modelDate:variant==='prior'?(proof.priorModelDate || metric.priorModelDate):(proof.modelDate || metric.modelDate)});
        else cell.setAttribute('aria-label','This period is not in the source row');
        row.append(cell);
      }
    });
    tbody.append(row);
  });
  table.append(tbody);
  return table;
}

function renderPriorityMetrics(report) {
  const model = report.forecastModel || {};
  const important = model.importantMetrics;
  document.getElementById('mobile-forecast-jump').hidden = !important?.found;
  clear(refs.priorityGrid);

  const range=(years,label)=>years?.length ? (years.length===1?years[0]:years[0]+'–'+years.at(-1))+' '+label : null;
  const actualRange=range(model.actualYears,'actual');
  const forecastRange=range(model.forecastYears,'forecast');
  const asOf=model.asOf?'Model as of '+model.asOf:model.modelDates?.length>1?'Multiple printed model dates':null;
  refs.forecastDescription.textContent = [actualRange, forecastRange, asOf].filter(Boolean).join(" · ");

  if (!important?.found) {
    refs.priorityCoverage.hidden = false;
    refs.priorityCoverage.textContent = "Model unavailable";
    refs.priorityCoverage.className = "coverage-pill warning";
    const card = make("article", "priority-card empty-priority");
    card.append(
      make("h3", "", "Morningstar valuation model was not found"),
      make("p", "", "Use the complete downloaded report PDF so the app can capture forecasts, valuation multiples, leverage, and revisions.")
    );
    refs.priorityGrid.append(card);
    return;
  }

  const coverage = important.coverage || { found: 0, expected: 16, sectionsFound: 0, sectionsExpected: 6 };
  const complete = coverage.found === coverage.expected && coverage.sectionsFound === coverage.sectionsExpected;
  refs.priorityCoverage.hidden = complete;
  refs.priorityCoverage.textContent = `${coverage.found} of ${coverage.expected} fields found`;
  refs.priorityCoverage.className = "coverage-pill warning";

  const sourceTableIds = [];
  const groups = orderedImportantGroups(important);
  groups.forEach((group) => {
    sourceTableIds.push(...group.metrics.flatMap(m=>(m.sources||[]).map(v=>v.tableId)));
  });
  const groupsHost = make("div", "key-metric-groups");
  groups.forEach((group) => groupsHost.append(renderMetricGroup(group,report)));
  refs.priorityGrid.append(groupsHost);

  if (important.revisions?.metrics?.length) {
    const panel = make("section", "forecast-revisions-panel");
    const heading = make("div", "forecast-revisions-heading");
    const description = [
      important.revisions.asOf && `Current model: ${important.revisions.asOf}`,
      important.revisions.priorAsOf && `Previous model: ${important.revisions.priorAsOf}`
    ].filter(Boolean).join(" · ");
    const headingCopy = make("div", "");
    headingCopy.append(
      make("h3", "", "Forecast revisions"),
      make("p", "", description || "Current model compared with the previous model")
    );
    heading.append(headingCopy);
    for(const page of new Set(important.revisions.metrics.flatMap(m=>m.sourcePages || [m.sourcePage]).filter(Boolean)))heading.append(sourcePdfButton(page));
    const tableScroll = make("div", "revision-table-scroll");
    tableScroll.append(renderRevisionTable(important.revisions,report));
    panel.append(heading, tableScroll);
    sourceTableIds.push(...important.revisions.metrics.flatMap(m=>(m.sources||[]).map(v=>v.tableId)));
    refs.priorityGrid.append(panel);
  }

  addYearFocus(refs.priorityGrid);
  appendSourceJump(refs.priorityGrid, sourceTableIds);
}

function renderFacts(report) {
  clear(refs.factsGrid);
  const definitions = new Map(FACT_DEFINITIONS.map((definition) => [definition.id, definition]));
  let missingCount = 0;
  factOrder.forEach((id) => {
    const definition = definitions.get(id);
    if (!definition) return;
    const missing = !report.facts[definition.id];
    if (missing) { missingCount++; return; }
    const value = displayFactValue(report, definition);
    const card = make("article", `fact-card ${missing ? "missing" : ""}`);
    const fact=make('strong','fact-value');quotedValue(fact,value,'morningstar',report.factEvidence?.[id],{reportDate:report.facts.reportDate});
    card.append(make("span", "fact-label", definition.label),fact);
    refs.factsGrid.append(card);
  });
  refs.factsGrid.style.setProperty('--fact-count', String(Math.max(1, refs.factsGrid.children.length)));
  const review = document.getElementById('summary-source-review');
  review.hidden = missingCount === 0;
  review.textContent = `${missingCount} summary ${missingCount === 1 ? 'field needs' : 'fields need'} source review`;
}

function renderSections(report) {
  clear(refs.sectionsList);
  const orderIndex = (id) => {
    const index = sectionOrder.indexOf(id);
    return index === -1 ? sectionOrder.length : index;
  };
  const ordered = [...report.sections].sort((left, right) => orderIndex(left.id) - orderIndex(right.id));
  ordered.forEach((section) => {
    if (!section.found && !preferences.showMissing) return;

    const card = make("details", `summary-card ${section.found ? "" : "missing"}`);
    card.open = ["analystNote", "valuation", "risk"].includes(section.id);
    const summary = make("summary");
    const title = make("div");
    title.append(make("h3", "", section.title));
    if (section.found) {
      const pages = section.sourcePages || [section.sourcePage];
      for (const page of pages) {
        const button = sourcePdfButton(page);
        if (pages.length > 1) button.textContent = `PDF p. ${page}`;
        title.append(button);
      }
    } else title.append(make("span", "summary-source", "Not captured · check source PDF"));
    summary.append(title, make("b", "", "+"));
    card.append(summary);

    const content = make("div", "summary-content");
    if (section.found) {
      const list = document.createElement("ul");
      section.bullets.forEach((bullet) => list.append(make("li", "", bullet)));
      content.append(list);
    } else {
      content.textContent = "This section was not captured. Check the original PDF to see whether it is provided.";
    }
    card.append(content);
    refs.sectionsList.append(card);
  });
}

function renderSourceTables(report) {
  clear(refs.tableTabs);
  clear(refs.sourceTableHost);

  const tables = sourceTables(report);
  refs.sourceSection.hidden = tables.length === 0;
  if (!tables.length) return;

  const markedRows = highlightedSourceRows(report.forecastModel?.importantMetrics);
  if (!tables.some((table) => table.id === activeTableId)) activeTableId = defaultSourceTableId(report);

  refs.historyToggle.textContent = showHistorical ? "Actual + forecast" : "Forecast only";
  refs.historyToggle.setAttribute("aria-pressed", String(showHistorical));

  tables.forEach((table) => {
    const markedCount = markedRows.get(table.id)?.size || 0;
    const button = make("button", table.id === activeTableId ? "tab-button active" : "tab-button");
    button.type = "button";
    button.dataset.tableId = table.id;
    button.append(
      make("strong", "", table.instanceLabel || table.title),
      make("span", "", markedCount ? `${markedCount} key fields` : `${table.rows.length} rows`)
    );
    refs.tableTabs.append(button);
  });

  const active = tables.find((table) => table.id === activeTableId) || tables[0];
  const selectedColumns = active.columns
    .map((column, index) => ({ ...column, sourceIndex: index }))
    .filter((column) => showHistorical || column.period !== "actual");

  const shell = make("div", "source-table-card");
  const top = make("div", "source-table-top");
  top.append(
    make("h3", "", active.instanceLabel || active.title),
    make("p", "", [active.description, active.asOf && `As of ${active.asOf}`].filter(Boolean).join(" · "))
  );
  top.append(sourcePdfButton(active.sourcePage));
  shell.append(top);

  const wrap = make("div", "source-table-wrap");
  const table = make("table", "source-table");
  const thead = document.createElement("thead");
  const headerRow = document.createElement("tr");
  headerRow.append(make("th", "sticky-metric", "Metric"));
  selectedColumns.forEach((column) => {
    const th = make("th", column.period === "forecast" ? "forecast-col" : "");
    const period = periodLabel(column.period);
    th.append(make("span", "period-chip", period), document.createTextNode(column.label));
    headerRow.append(th);
  });
  thead.append(headerRow);
  table.append(thead);

  const tbody = document.createElement("tbody");
  active.rows.forEach((rowData) => {
    const row = document.createElement("tr");
    const isMarked = markedRows.get(active.id)?.has(rowData.key);
    if (isMarked) row.className = "priority-source-row";
    const rowHeader = make("th", "sticky-metric");
    rowHeader.append(document.createTextNode(sourceRowLabel(active,rowData)));
    row.append(rowHeader);
    selectedColumns.forEach((column) => {
      const raw=rowData.values[column.sourceIndex],proof=rowData.cells?.[column.sourceIndex] || {};
      const validation=proof.validation || rowData.cellValidation?.[column.sourceIndex] || rowData.validation;
      const cell=make('td',column.period==='forecast'?'forecast-col':'',validation==='review-alignment'?'Review':peerRatingText(rowData.label,column.period,raw) ?? 'Not captured');
      attachEvidence(cell,{metric:rowData.label,raw,period:column.label,kind:column.period,variant:column.variant,basis:proof.basis,unit:proof.unit,modelDate:proof.modelDate,validation,sourceBounds:proof.sourceBounds || rowData.bounds,sourcePrecision:proof.sourcePrecision,sourcePage:rowData.sourcePage || active.sourcePage});row.append(cell);
    });
    tbody.append(row);
  });
  table.append(tbody);
  wrap.append(table);
  shell.append(wrap);
  refs.sourceTableHost.append(shell);
}

function renderQualityList(title, items, emptyText) {
  const card = make("article", "quality-card");
  card.append(make("h3", "", title));
  const list = document.createElement("ul");
  if (items.length) items.forEach((item) => list.append(make("li", "", item)));
  else list.append(make("li", "muted-cell", emptyText));
  card.append(list);
  return card;
}

function renderQuality(report) {
  const quality = report.completeness;
  clear(refs.qualityDetail);

  const explainer = make("p", "quality-explainer");
  explainer.textContent = `${quality.captured} of ${quality.possible} expected source items were recognized. This is an extraction check, not an accuracy score. An unrecognized item may be absent from the PDF or may not have been extracted; check the original source.`;
  refs.qualityDetail.append(explainer);

  const columns = make("div", "quality-columns");
  const missingItems = [
    ...(report.captureIssues || []).map(item => `Page ${item.sourcePage}: ${item.metric || item.section || "Table"} — ${item.reason}${item.rawValues?.length ? " Raw values: " + item.rawValues.join(" · ") : ""}`),
    ...(quality.missingFacts || []).map((item) => `Fact: ${item.label}`),
    ...(quality.missingForecastTables || []).map((item) => `Forecast table: ${item.label}`),
    ...(quality.missingSections || []).map((item) => `Section: ${item.label}`)
  ];
  const notProvidedItems = [
    ...(quality.notProvidedFacts || []).map((item) => `Fact: ${item.label}`),
    ...(quality.notProvidedSections || []).map((item) => `Section: ${item.label}`)
  ];
  const reviewCount = missingItems.length;
  refs.qualityScore.textContent = reviewCount ? `${reviewCount} ${reviewCount === 1 ? "item needs" : "items need"} review` : "No capture issues flagged";
  refs.qualityScore.className = `coverage-pill ${reviewCount ? (quality.score >= 60 ? "warning" : "danger") : "complete"}`;
  columns.append(
    renderQualityList("Not captured or needs review", missingItems, "No capture issues were flagged. This does not independently verify every figure.")
  );
  if (notProvidedItems.length) columns.append(renderQualityList("Not provided in source", notProvidedItems, ""));
  refs.qualityDetail.append(columns);

  if (report.dataIntegrity?.checks?.length) {
    const checks = make("div", "integrity-list");
    checks.append(make("h3", "", "Consistency checks"));
    report.dataIntegrity.checks.forEach((check) => {
      const item = make("article", `integrity-item ${check.status}`);
      item.append(make("strong", "", check.label), make("p", "", check.detail));
      checks.append(item);
    });
    refs.qualityDetail.append(checks);
  }
}

function renderReport(report) {
  reportFinder.reset();
  document.getElementById("find-report").hidden = false;
  currentMode = "morningstar";
  currentArgusBundle = null;
  const firstOpen=setScreen("report");
  refs.argusReportView.hidden = true;
  refs.reportView.hidden = false;
  refs.reportMenu.hidden = false;
  refs.workspaceContext.textContent = "Morningstar equity analyst report";
  refs.workspaceTitle.textContent = titleWithTicker(report);
  displayPhoneTicker(report.ticker);
  if(firstOpen)refs.workspaceTitle.focus({preventScroll:true});
  refs.providerBadge.textContent = `${report.provider} equity analyst report`;
  refs.tickerMark.textContent = report.ticker || libraryAvatar({ title: report.title });
  refs.reportTitle.textContent = titleWithTicker(report);
  refs.reportMeta.textContent = [
    report.facts.reportDate && `Report date ${report.facts.reportDate}`,
    report.forecastModel?.asOf && `Model as of ${report.forecastModel.asOf}`,
    report.facts.analyst && `Analyst ${report.facts.analyst}`
  ].filter(Boolean).join(" · ");
  renderStars(report.facts.starRating);
  const gap=missingPageNote(report.textCoverage);
  if(gap){const notice=make('span','source-page-gap',gap);notice.append(sourcePdfButton(report.textCoverage.missingPages[0]));refs.reportMeta.append(notice);}
  const proofs=report.factEvidence || {};
  const ratingDate=document.getElementById('rating-date');
  ratingDate.hidden=!proofs.starRating?.date;
  ratingDate.replaceChildren();
  if (!ratingDate.hidden) {
    const rating=proofs.starRating;
    quotedValue(ratingDate,rating.date,'morningstar',{...rating,raw:rating.value},{reportDate:report.facts.reportDate});
  }
  for(const [id,node] of [['currentPrice',refs.heroPrice],['fairValue',refs.heroFairValue],['priceFairValue',refs.heroPriceFve],['economicMoat',refs.heroMoat]]){
    const value=id==='economicMoat'?displayFactValue(report,{id}):report.facts[id] ?? '—';
    quotedValue(node,value,'morningstar',proofs[id],{reportDate:report.facts.reportDate});
  }
  document.getElementById('price-date').textContent=proofs.currentPrice?.date || 'As printed in the PDF';
  document.getElementById('fair-value-date').textContent=proofs.fairValue?.date || 'Morningstar estimate';
  refs.heroMoatTrend.textContent = report.facts.moatTrend ? `Moat trend: ${report.facts.moatTrend}` : proofs.economicMoat ? 'Trend not shown in rating strip' : 'Moat trend not captured';

  renderFacts(report);
  renderPriorityMetrics(report);
  renderSections(report);
  renderSourceTables(report);
  renderQuality(report);
  renderLibrary();
  restoreReadingPlace();
}


function setLoadingDisabled(disabled) {
  if (disabled) { sourceViewer.close(); metricReader.close(); periodReader.close(); reportFinder.close(); }
  document.getElementById("find-report").disabled = disabled;
  refs.reportLibrary.inert = disabled;
  refs.reportLibrary.setAttribute('aria-busy', String(disabled));
  refs.reportMenu.querySelectorAll('button').forEach(button => { button.disabled = disabled; });
  refs.openPdf.disabled = disabled;
  document.getElementById("clear-session").disabled = disabled || !window.desktopApi.hasReports();
  refs.fileInput.disabled = disabled;
  document.getElementById("toolbar-add-report").setAttribute('aria-disabled',String(disabled));
  refs.sidebarOpenMorningstar.disabled = disabled;
  refs.sidebarOpenArgus.disabled = disabled;
  refs.chooseMorningstar.disabled = disabled;
  refs.chooseArgus.disabled = disabled;
}

function normalizeDocumentBytes(document) {
  return {
    name: document.name || "Research report.pdf",
    bytes: byteView(document.bytes)
  };
}

// Only reuse objects actually produced by this tab's PDF extractor. Weak keys
// release layouts when a staged import or the active report is discarded.
const inspectedDocuments=new WeakSet(),models=new WeakMap(),modelCache=createModelCache();
function modelFor(doc) {
  if(!models.has(doc)) {
    const model=doc.type==='morningstar'?analyzeReport(doc.rawText,preferences,{
      title:cleanFileTitle(doc.name),fileName:doc.name,document:doc,sourceType:'pdf',capturedAt:new Date().toISOString()
    }):parseArgusDocument({...doc,fileName:doc.name,sourceType:'pdf'});
    models.set(doc,model);
  }
  return models.get(doc);
}
function bundleFromDocuments(docs){ return combineParsedArgusReports(docs.map(modelFor)); }
async function extractDocuments(documents, providerHint = null, progress = setStatus) {
  const extracted = [];
  for (let index = 0; index < documents.length; index += 1) {
    if(inspectedDocuments.has(documents[index])){extracted.push(documents[index]);continue;}
    const document = normalizeDocumentBytes(documents[index]);
    if (document.bytes.byteLength > 60 * 1024 * 1024) throw new Error("Choose PDF files smaller than 60 MB each.");
    const contentHash=await pdfHash(document.bytes);
    const cached=modelCache.read(contentHash,document.name);
    if(cached){
      const inspected={...document,contentHash,type:cached.type};
      models.set(inspected,cached.model);inspectedDocuments.add(inspected);extracted.push(inspected);continue;
    }
    const arrayBuffer = isolatedArrayBuffer(document.bytes);
    const prefix = documents.length > 1 ? `File ${index + 1}/${documents.length} · ` : "";
    let layout;
    try {layout=await extractPdfDocument(pdfjsLib,arrayBuffer,(page,total)=>{
      progress(prefix+'Reading page '+page+' of '+total,'busy');
    });} catch(error){const message=pdfOpenMessage(error,document.name);if(message)throw new Error(message);throw error;}
    const trimmed = layout.text.trim();
    if (trimmed.length > 2_500_000) throw new Error("This PDF is too large to process without truncating data.");
    if (!layout.textCoverage.readablePages) throw new Error('No selectable text was found in '+document.name+'. If this is a scan, choose the original downloadable report.');
    const detected = detectResearchDocument(trimmed);
    if(detected.type==='unknown')throw new Error(document.name+' is not recognized as a Morningstar equity report or an Argus Analyst, A6, or Options report. Choose the provider’s original PDF.');
    const inspected={ ...document, ...layout, contentHash, rawText: trimmed, type: detected.type };
    inspectedDocuments.add(inspected);extracted.push(inspected);
  }

  const kinds = extracted.map((document) => document.type);
  const hasMorningstar = kinds.includes("morningstar");
  const hasArgus = kinds.some((kind) => String(kind).startsWith("argus-"));
  if (hasMorningstar && hasArgus) throw new Error("Morningstar and Argus reports cannot be combined in the same import.");
  if (kinds.includes("unknown")) throw new Error("One selected PDF was not recognized as a supported Morningstar or Argus report.");
  if (providerHint === "morningstar" && !hasMorningstar) throw new Error("That PDF does not appear to be a Morningstar Equity Analyst report.");
  if (providerHint === "argus" && !hasArgus) throw new Error("Those PDFs do not appear to be supported Argus reports.");
  if (hasMorningstar && extracted.length !== 1) throw new Error("Morningstar uses one complete PDF. Select only one Morningstar report.");
  if (hasArgus) {
    if (extracted.length > 3) throw new Error("Choose up to three Argus PDFs: Analyst, A6, and Options.");
    const duplicates = kinds.filter((kind, index) => kinds.indexOf(kind) !== index);
    if (duplicates.length) throw new Error("Select only one copy of each Argus report type (Analyst, A6, Options).");
  }
  return { extracted, mode: hasArgus ? "argus" : "morningstar" };
}

function renderArgusBundle(bundle) {
  reportFinder.reset();
  document.getElementById("find-report").hidden = false;
  currentMode = "argus";
  currentReport = null;
  currentArgusBundle = bundle;
  const firstOpen=setScreen("report");
  refs.reportView.hidden = true;
  refs.argusReportView.hidden = false;
  refs.reportMenu.hidden = false;
  refs.workspaceContext.textContent = bundle.reports.length === 1 ? "Argus " + bundle.reports[0].label : `Argus · ${bundle.reports.length} reports`;
  refs.workspaceTitle.textContent = bundle.ticker ? `${bundle.title} (${bundle.ticker})` : bundle.title;
  displayPhoneTicker(bundle.ticker);
  if(firstOpen)refs.workspaceTitle.focus({preventScroll:true});
  renderArgusReport(refs.argusReportView, bundle, { onToast: showToast });
  renderLibrary();
  restoreReadingPlace();
}

async function persistMorningstar(document, existingRecord = null) {
  if (existingRecord) return existingRecord;
  if (!window.desktopApi?.importPdf) return null;
  setStatus("Opening Morningstar PDF", "busy");
  return window.desktopApi.importPdf({ name: document.name, bytes: document.bytes });
}

async function persistArgus(documents, existingRecord = null, updateId = null) {
  if (existingRecord) return existingRecord;
  if (!window.desktopApi?.importBundle) return null;
  setStatus(documents.length === 1 ? "Opening Argus PDF" : "Opening Argus reports", "busy");
  return window.desktopApi.importBundle({ updateId, documents: documents.map((document) => ({ name: document.name, bytes: document.bytes, sourceType: document.type, reportDate:modelFor(document)?.reportDate,exchange:modelFor(document)?.exchange })) });
}

async function processDocuments(documents, providerHint = null, existingRecord = null, updateId = null) {
  if (!documents?.length) return false;
  const version = sessionVersion;
  setLoadingDisabled(true);
  setStatus(documents.length > 1 ? `Reading ${documents.length} PDFs` : "Reading PDF", "busy");

  try {
    const { extracted, mode } = await extractDocuments(documents, providerHint);
    if (version !== sessionVersion) return false;

    if (mode === "morningstar") {
      const document = extracted[0];
      const parsedReport = modelFor(document);
      const savedRecord = await persistMorningstar(document, existingRecord);
      if (version !== sessionVersion) return false;
      rememberReadingPlace();
      currentFileName = document.name;
      currentRecord = savedRecord;
      currentReport = parsedReport;
      const place = readingPlaces.get(savedRecord?.id);
      activeTableId = place?.activeTableId || defaultSourceTableId(currentReport);
      showHistorical = place?.showHistorical ?? true;
      refs.qualityDetail.closest('details').open = false;
      renderReport(currentReport);
      renderOriginalPdfActions(extracted);
      if (currentRecord?.id && window.desktopApi?.updateReport) {
        const updated = await window.desktopApi.updateReport({ id: currentRecord.id, metadata: reportMetadata(currentReport) });
        if (version !== sessionVersion) return false;
        currentRecord = updated;
      }
    } else {
      const bundle = bundleFromDocuments(extracted);
      // A guided import already names its destination. For the main file picker
      // and drag-and-drop, offer compatible editions before changing the session.
      if(!providerHint && !existingRecord && !updateId && savedReports.some(r=>r.provider==='Argus')){
        const incoming=extracted.map(d=>{
          const m=modelFor(d);
          return {hash:d.contentHash,type:d.type,title:m.title,ticker:m.ticker,exchange:m.exchange,reportDate:m.reportDate};
        });
        const plan=planArgusIntake(savedReports,incoming);
        let choice=plan.existing?{record:plan.existing,additions:[]}:null;
        if(!choice && plan.choices.length){
          setStatus('Choose how to open');
          const answer=await relatedArgus.ask(plan.choices,incoming,currentRecord?.id);
          if(version!==sessionVersion)return false;
          if(answer.kind==='cancel'){setStatus(currentRecord?'In this session':'Ready');return false;}
          if(answer.kind==='existing')choice=answer.choice;
        }
        if(choice){
          const id=choice.record.id, adding=new Set(choice.additions.map(d=>d.hash));
          const base=currentRecord?.id===id?{record:currentRecord,documents:sourceDocuments}:await window.desktopApi.openSavedReport(id);
          if(version!==sessionVersion)return false;
          const ok=await processDocuments([...base.documents,...extracted.filter(d=>adding.has(d.contentHash))],'argus',adding.size?null:base.record,adding.size?id:null);
          if(ok && version===sessionVersion)showToast(adding.size?'Added to the open Argus report.':'This PDF is already in this report.');
          return ok;
        }
      }
      const savedRecord = await persistArgus(extracted, existingRecord, updateId);
      if (version !== sessionVersion) return false;
      rememberReadingPlace();
      currentFileName = extracted.map((item) => item.name).join(", ");
      currentRecord = savedRecord;
      renderArgusBundle(bundle);
      renderOriginalPdfActions(extracted);
      if (currentRecord?.id && window.desktopApi?.updateReport) {
        const updated = await window.desktopApi.updateReport({ id: currentRecord.id, metadata: argusMetadata(bundle) });
        if (version !== sessionVersion) return false;
        currentRecord = updated;
      }
    }

    if (version !== sessionVersion) return false;
    if(currentRecord?.id)for(const d of extracted){
      // Avoid a large temporary serialized model on a phone. Such PDFs still
      // open in full and take the ordinary extraction path on a return visit.
      if(d.bytes.byteLength<=8*1024*1024 && (d.rawText?.length||0)<=550000 &&
         currentRecord.documents?.some(f=>f.hash===d.contentHash && f.name===d.name))modelCache.keep(d.contentHash,d.name,d.type,modelFor(d));
    }
    await refreshLibrary();
    if (version !== sessionVersion) return false;
    setStatus(currentRecord ? "In this session" : "Session unavailable", currentRecord ? "ready" : "warning");
    document.dispatchEvent(new CustomEvent('reader:report',{detail:{record:currentRecord,report:mode==='morningstar'?currentReport:currentArgusBundle,mode}}));
    return true;
  } catch (error) {
    if (version !== sessionVersion) return false;
    setStatus("Could not read report", "error");
    showError(error.message || "The report could not be read.");
    return false;
  } finally {
    refs.fileInput.value = "";
  }
}

function showProviderDialog() {
  if (operationBusy) return;
  if (refs.providerDialog?.showModal) refs.providerDialog.showModal();
  else refs.fileInput.click();
}

const argusImporter = createArgusImporter({
  inspect: async files => (await extractDocuments(files, 'argus', () => {})).extracted,
  validate: bundleFromDocuments,
  commit: (docs, updateId) => runReportOperation(() => processDocuments(docs, 'argus', null, updateId))
});

function showArgusImporter() {
  if (operationBusy) return;
  if (refs.providerDialog?.open) refs.providerDialog.close();
  return argusImporter.show();
}
export function openStartFiles(files) { return loadBrowserFiles(files); }
export function openStartArgus() {
  const dialog=document.getElementById('argus-import-dialog');
  dialog.addEventListener('close',()=>{if(refs.emptyState.hidden)refs.workspaceTitle.focus({preventScroll:true});},{once:true});
  showArgusImporter();
}

function loadBrowserFiles(fileList,provider=null) {
  const files=Array.from(fileList || []);
  if (!files.length) return;
  return runReportOperation(() => readBrowserFiles(files,provider));
}

async function readBrowserFiles(fileList,provider) {
  const version=sessionVersion;
  const files = [...(fileList || [])];
  if (!files.length) return false;
  const issue=fileSelectionProblem(files);
  if(issue){showError(issue);return false;}
  const documents = [];
  for (const file of files) {
    setStatus('Reading '+file.name+' from your device…','busy');
    let doc;
    try { doc=await readLocalPdf(file); }
    catch(error) { if(version===sessionVersion){setStatus('Could not read file','error');showError(error.message);} return false; }
    if(version!==sessionVersion)return false;
    documents.push(doc);
  }
  return processDocuments(documents,provider);
}

function openSavedReport(id) { return runReportOperation(() => readSavedReport(id)); }

async function readSavedReport(id) {
  if (!id || currentRecord?.id === id || !window.desktopApi?.openSavedReport) return;
  const version = sessionVersion;
  const record = savedReports.find((item) => item.id === id);
  try {
    setStatus("Opening report", "busy");
    const result = await window.desktopApi.openSavedReport(id);
    if (version !== sessionVersion) return;
    if (result.documents?.length) {
      await processDocuments(result.documents, "argus", result.record);
    } else {
      await processDocuments([{ name: result.record.fileName, bytes: result.bytes }], "morningstar", result.record);
    }
  } catch (error) {
    if (version !== sessionVersion) return;
    setStatus("Could not open report", "error");
    showError(error.message || "The report could not be opened.");
    if (record) await refreshLibrary();
  }
}

function removeSavedReport(id) { return runReportOperation(() => deleteSavedReport(id)); }

async function deleteSavedReport(id) {
  const record = savedReports.find((item) => item.id === id);
  if (!record || !window.desktopApi?.removeReport) return;
  const result = await window.desktopApi.removeReport({ id, name: displayRecordName(record) });
  if (!result?.removed) return;

  const removedCurrent = currentRecord?.id === id;
  readingPlaces.delete(id);
  if (removedCurrent) currentRecord = null;
  await refreshLibrary();
  modelCache.retain(savedReports);
  showToast("Report removed from this session.");
  if (removedCurrent) {
    if (savedReports.length) await readSavedReport(savedReports[0].id);
    else showEmptyState();
  }
}

function currentSummaryText() {
  if (currentMode === "argus" && currentArgusBundle) return buildArgusPlainTextSummary(currentArgusBundle);
  if (currentMode === "morningstar" && currentReport) return buildPlainTextSummary(currentReport, preferences);
  return "";
}

async function copyCurrentSummary() {
  const summary = currentSummaryText();
  if (!summary) return;
  await navigator.clipboard.writeText(summary);
  refs.reportMenu.open = false;
  showToast("Text summary copied.");
}

async function saveCurrentSummary() {
  const summary = currentSummaryText();
  if (!summary) return;
  const base = currentMode === "argus" ? (currentArgusBundle?.ticker || currentArgusBundle?.title) : (currentReport?.ticker || currentReport?.title);
  const provider = currentMode === "argus" ? "Argus" : "Morningstar";
  const defaultName = `${safeFileBase(base)}-${provider}-summary.txt`;
  refs.reportMenu.open = false;

  if (window.desktopApi?.saveSummary) {
    const result = await window.desktopApi.saveSummary({ defaultName, text: summary });
    if (!result?.canceled) showToast("Text summary saved.");
    return;
  }

  const url = URL.createObjectURL(new Blob([summary], { type: "text/plain" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = defaultName;
  link.click();
  URL.revokeObjectURL(url);
}

async function initialize() {
  try {
    await refreshLibrary();
    if (savedReports.length) await openSavedReport(savedReports[0].id);
    else showEmptyState();
  } catch (error) {
    showEmptyState();
    showError(error.message || "Session reports could not be loaded.");
  }
}

refs.openPdf.addEventListener("click", showProviderDialog);
refs.chooseArgus.addEventListener("click", showArgusImporter);
refs.sidebarOpenArgus.addEventListener("click", showArgusImporter);

// A native picker owns its own cancellation. Do not lock the report or
// allocate a pending promise while the user is deciding whether to pick a file.
const reportPickers=[refs.fileInput,refs.chooseMorningstar,refs.sidebarOpenMorningstar];
function takeSelection(input) {
  const files=Array.from(input.files || []);
  if(!files.length || input.disabled) return;
  input.value=''; // input, change and a returning focus can describe the same selection.
  if(input===refs.chooseMorningstar && refs.providerDialog.open)refs.providerDialog.close();
  if(input===refs.sidebarOpenMorningstar && mobileQuery.matches)setSidebarCollapsed(true);
  void loadBrowserFiles(files,input===refs.fileInput?null:'morningstar');
}
for(const input of reportPickers)for(const name of ['input','change'])input.addEventListener(name,()=>takeSelection(input));
const resumePickers=()=>reportPickers.forEach(takeSelection);
window.addEventListener('focus',resumePickers);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)resumePickers();});
refs.librarySearch.addEventListener("input", renderLibrary);
refs.libraryProviderFilter?.addEventListener("click", (event) => {
  const button = event.target.closest("[data-library-provider]");
  if (!button) return;
  activeLibraryProvider = button.dataset.libraryProvider || "all";
  refs.libraryProviderFilter.querySelectorAll("[data-library-provider]").forEach((item) => item.classList.toggle("active", item === button));
  renderLibrary();
});
refs.copySummary.addEventListener("click", copyCurrentSummary);
refs.saveSummary.addEventListener("click", saveCurrentSummary);
refs.removeCurrentReport.addEventListener("click", () => currentRecord && removeSavedReport(currentRecord.id));

refs.reportLibrary.addEventListener("click", (event) => {
  const remove = event.target.closest("[data-remove-report-id]");
  if (remove) {
    event.stopPropagation();
    removeSavedReport(remove.dataset.removeReportId);
    return;
  }
  const item = event.target.closest("[data-report-id]");
  if (item) openSavedReport(item.dataset.reportId);
});
refs.reportLibrary.addEventListener("keydown", (event) => {
  if (event.key !== "Enter" && event.key !== " ") return;
  if (event.target.closest("button")) return;
  const item = event.target.closest("[data-report-id]");
  if (item) {
    event.preventDefault();
    openSavedReport(item.dataset.reportId);
  }
});

refs.historyToggle.addEventListener("click", () => {
  showHistorical = !showHistorical;
  if (currentReport) renderSourceTables(currentReport);
});

refs.tableTabs.addEventListener("click", (event) => {
  const button = event.target.closest("[data-table-id]");
  if (!button || !currentReport) return;
  activeTableId = button.dataset.tableId;
  renderSourceTables(currentReport);
});

document.addEventListener("click", (event) => {
  const sourceButton = event.target.closest("[data-open-table]");
  if (sourceButton && currentReport) {
    activeTableId = sourceButton.dataset.openTable;
    renderSourceTables(currentReport);
    refs.sourceSection.scrollIntoView({ behavior: "smooth", block: "start" });
    return;
  }

  const navButton = event.target.closest("[data-scroll-target]");
  // Section navigation handles scrolling and expands source checks when needed.

  if (refs.reportMenu.open && !event.target.closest("#report-menu")) refs.reportMenu.open = false;
});

const reportFileDrag=event=>refs.emptyState.hidden&&!document.querySelector('dialog[open]')&&Array.from(event.dataTransfer?.types||[]).includes('Files');
document.addEventListener("dragenter", (event) => {
  if(!reportFileDrag(event))return;
  event.preventDefault();
  dragDepth += 1;
  refs.dropOverlay.hidden = false;
});
document.addEventListener("dragover", (event) => {if(reportFileDrag(event))event.preventDefault();});
document.addEventListener("dragleave", (event) => {
  if(!dragDepth)return;
  event.preventDefault();
  dragDepth = Math.max(0, dragDepth - 1);
  if (!dragDepth) refs.dropOverlay.hidden = true;
});
document.addEventListener("drop", (event) => {
  if(!reportFileDrag(event))return;
  event.preventDefault();
  dragDepth = 0;
  refs.dropOverlay.hidden = true;
  loadBrowserFiles(event.dataTransfer?.files);
});

window.desktopApi?.onAddReportFromMenu?.(showProviderDialog);
// Library preferences affect layout only, never report contents.
const sidebarToggle = document.getElementById('toggle-sidebar');
const sidebar = document.getElementById('library-sidebar');
const shell = document.querySelector('.app-shell');
const mobileQuery = window.matchMedia('(max-width: 760px)');
const backdrop = document.getElementById('library-backdrop');
function setScreen(screen) {
  const changed=shell.dataset.screen!==screen;
  const home=screen==='start';
  shell.dataset.screen=screen;refs.emptyState.hidden=!home;
  document.getElementById(home?'start-error-slot':'reading-error-slot').append(document.getElementById('operation-error'));
  if(changed)setSidebarCollapsed(home||mobileQuery.matches||preferredSidebar());
  return changed;
}
function setSidebarCollapsed(collapsed) {
  if(shell.dataset.screen==='start')collapsed=true;
  shell.classList.toggle('sidebar-collapsed', collapsed);
  sidebar.hidden = collapsed;
  document.querySelector('.top-bar').prepend(sidebarToggle);
  sidebarToggle.querySelector('.sidebar-toggle-label').textContent = mobileQuery.matches ? 'Reports' : collapsed ? 'Show reports' : 'Hide reports';
  sidebarToggle.setAttribute('aria-expanded', String(!collapsed));
  sidebarToggle.setAttribute('aria-label', collapsed ? 'Show reports' : 'Hide reports');
  backdrop.hidden = collapsed || !mobileQuery.matches;
  refs.workspace.inert = !collapsed && mobileQuery.matches;
  if (!collapsed && mobileQuery.matches) document.getElementById('close-library').focus({preventScroll:true});
}
let desktopSidebarCollapsed = false;
function preferredSidebar() { return desktopSidebarCollapsed; }
setSidebarCollapsed(mobileQuery.matches || preferredSidebar());
sidebarToggle.addEventListener('click', () => {
  const collapsed = !sidebar.hidden;
  setSidebarCollapsed(collapsed);
  if (!mobileQuery.matches) desktopSidebarCollapsed = collapsed;
});
backdrop.onclick=()=>{setSidebarCollapsed(true);sidebarToggle.focus();};
document.getElementById('close-library').onclick=backdrop.onclick;
sidebar.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&mobileQuery.matches){setSidebarCollapsed(true);sidebarToggle.focus();}
 if(e.key==='Tab'&&mobileQuery.matches&&!sidebar.hidden){const items=[...sidebar.querySelectorAll('button:not([hidden]):not(:disabled),input,a,[tabindex=\"0\"]')].filter(n=>n.offsetParent!==null);const first=items[0],last=items.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}}
});
sidebar.addEventListener('click',e=>{if(mobileQuery.matches && e.target.closest('[data-report-id], #open-pdf, #sidebar-open-argus'))setSidebarCollapsed(true);});
mobileQuery.addEventListener('change',()=>setSidebarCollapsed(mobileQuery.matches || preferredSidebar()));
function resetSessionView() {
  sessionVersion++;
  readingPlaces.clear();modelCache.clear();relatedArgus.reset();
  savedReports = [];
  showEmptyState();
  for (const key of ['priorityGrid','factsGrid','sectionsList','sourceTableHost','tableTabs','argusReportView']) clear(refs[key]);
  for (const key of ['reportTitle','reportMeta','heroPrice','heroFairValue','heroPriceFve','heroMoat','heroMoatTrend','forecastDescription','priorityCoverage','qualityScore','qualityDetail']) refs[key].textContent = '';
  clear(document.getElementById('original-pdf-actions'));
  clear(refs.starRating);
  refs.starRating.removeAttribute('aria-label');
  for (const id of ['price-date','fair-value-date','rating-date','ticker-mark']) clear(document.getElementById(id));
  document.getElementById('rating-date').hidden = true;
  for(const input of reportPickers)input.value='';
  refs.librarySearch.value = '';
  activeLibraryProvider = 'all';
  refs.libraryProviderFilter.querySelectorAll('[data-library-provider]').forEach(b => b.classList.toggle('active', b.dataset.libraryProvider === 'all'));
  argusImporter.reset();
  const errorBox=document.getElementById('operation-error');errorBox.querySelector('span').textContent='';errorBox.hidden=true;
  clearTimeout(toastTimer);refs.toast.textContent='';refs.toast.hidden=true;
  renderLibrary();
}
document.addEventListener('reader:session-cleared', resetSessionView);
document.getElementById('clear-session').onclick = () => runReportOperation(async () => {
  if (!window.confirm('Clear all reports in this tab? Your original files are unchanged.')) return;
  window.desktopApi.clearSession();
  resetSessionView();
  if (mobileQuery.matches) setSidebarCollapsed(true);
  showToast('Session cleared.');
});

export const readerReady=initialize();
