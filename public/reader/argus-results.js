import {quotedValue} from './quoted-value.js';
import {missingPageNote} from './pdf-document.js';
import {addYearFocus,tagYear} from './year-focus.js';
import {linkPeriodHeadings,sourcePeriods} from './period-reader.js';
import { buildArgusPlainTextSummary } from "./argus-parser.js";

import {tablePeriods,rowPeriod,periodLabel} from './report-periods.js';
function make(tag, className = "", text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

function clear(node) {
  node.replaceChildren();
}

function valueOrDash(value) {
  return value === null || value === undefined || value === "" ? "—" : String(value);
}

function sourcePill(report, page = null) {
  const pill = make("button", "argus-source-pill source-pdf-button", [report?.label || "Argus source", page ? `p. ${page}` : null].filter(Boolean).join(" · "));
  const detail = [report?.reportDate, page ? `p. ${page}` : null].filter(Boolean).join(" · ");
  pill.type = "button";
  pill.dataset.sourceType = report?.type || "";
  if (page) pill.dataset.sourcePage = String(page);
  pill.title = `View original PDF${page ? ` at page ${page}` : ""}${detail ? ` · ${detail}` : ""}`;
  pill.setAttribute("aria-label", `${pill.textContent}: ${pill.title}`);
  return pill;
}

function addKeyValueGrid(parent, items, className = "argus-kv-grid") {
  const grid = make("div", className);
  items.filter((item) => item && (item.value !== null && item.value !== undefined && item.value !== "")).forEach((item) => {
    const card = make("div", "argus-kv");
    card.append(make("small", "", item.label), make("strong", item.emphasis ? "argus-kv-emphasis" : "", valueOrDash(item.value)));
    if (item.note) card.append(make("span", "", item.note));
    grid.append(card);
  });
  parent.append(grid);
  return grid;
}

function sectionHeading(kicker, title, description, report = null, page = null) {
  const wrapper = make("div", "argus-section-heading");
  const copy = make("div");
  copy.append(...(kicker ? [make("span", "section-kicker", kicker)] : []), make("h2", "", title));
  if (description) copy.append(make("p", "section-description", description));
  wrapper.append(copy);
  if (report) wrapper.append(sourcePill(report, page));
  return wrapper;
}

function appendHighlights(parent, items = []) {
  if (!items.length) return;
  const list = make("ul", "argus-highlight-list");
  items.forEach((item) => list.append(make("li", "", item)));
  parent.append(list);
}

function renderTable(table, report, chart = false) {
  const wrap = make("div", "argus-table-wrap");
  wrap.tabIndex = 0;
  wrap.setAttribute("role", "region");
  wrap.setAttribute("aria-label", `${table.title || "Financial table"}: financial periods and values`);
  const tableNode = make("table", "argus-data-table");
  tableNode.dataset.seriesGroup=table.title || "Financial table";
  if(report){tableNode.dataset.seriesSource=report.label||"Argus";if(report.reportDate)tableNode.dataset.seriesReportDate=report.reportDate;}
  const thead = make("thead");
  const headRow = make("tr");
  const narrow = chart && table.rows.length <= 2;
  const axis = make("th", "", "Metric");
  if (narrow) {
    // Use the original cells for a vertical layout on small screens.
    tableNode.classList.add("argus-by-period");
    tableNode.style.setProperty("--measures", String(table.rows.length));
    axis.replaceChildren(make("span","wide-axis","Metric"),make("span","phone-axis","Period"));
  }
  headRow.append(axis);
  const periods=tablePeriods(table);
  table.columns.forEach((column, index) => {
    const {period,mixed}=periods[index];
    const suffix=mixed?' · By row':period==='forecast'?' · Est.':period==='actual'?' · Actual':period==='not specified'?' · Type unclear':'';
    const head=tagYear(make('th',period==='forecast'?'forecast-col':'',column+suffix),table.columnMeta?.[index]?.year);
    if (narrow && suffix) head.replaceChildren(make('span','period-text',column),make('span','period-kind',suffix));
    head.scope="col";head.dataset.printedPeriod=column;
    head.dataset.periodType=mixed?'mixed':(period || '');
    if(!mixed&&period==='not specified')head.title='The PDF does not establish whether this period is actual or estimated.';
    headRow.append(head);
  });
  thead.append(headRow);
  const tbody = make("tbody");
  table.rows.forEach((row) => {
    const tr = make("tr");tr.dataset.seriesLabel=row.label;
    if(table.sourcePage)tr.dataset.seriesPages=String(table.sourcePage);
    tr.append(make("th", "", row.label));
    row.values.forEach((value, index) => {
      const cell=row.cells?.[index], validity=cell?.validation || row.cellValidation?.[index] || row.validation;
      const displayed=validity==='review-alignment'?'Review':value==null?'Not captured':valueOrDash(value);
      const td=make('td', cell?.periodType==='forecast'?'forecast-col':'', displayed);
      tagYear(td,table.columnMeta?.[index]?.year);
      if(periods[index].mixed){const m=rowPeriod(table,row,index);
        td.append(make('small','row-period',[periodLabel(m.period),m.estimateSource].filter(Boolean).join(' · ')));}
      if (cell) td.title = [cell.raw, cell.unit, cell.basis !== 'not specified' && cell.basis, cell.periodType, cell.modelDate && `Model ${cell.modelDate}`, cell.sourcePage && `Page ${cell.sourcePage}`, cell.validation].filter(Boolean).join(' · ');
      if(cell)td.dataset.evidence=JSON.stringify({metric:row.label,section:table.title,tableId:table.id,reportDate:report?.reportDate,period:table.columns[index],raw:cell.raw,unit:cell.unit,basis:cell.basis,kind:cell.periodType,estimateSource:cell.estimateSource,variant:cell.variant,modelDate:cell.modelDate,sourceBounds:cell.sourceBounds,sourcePrecision:cell.sourcePrecision,status:cell.validation==='review-alignment'?'Ambiguous alignment; verify the original':cell.status==='source-missing'?'The report prints a dash or N/A':cell.status==='nil'?'Nil (as reported)':cell.status==='not-meaningful'?'Not meaningful (as reported)':cell.status==='not-captured'?'No value extracted':cell.status==='unresolved'?'Unresolved format; preserved as printed':`${cell.status}; ${cell.validation}`});
      if(cell?.sourcePage&&cell?.reportType){td.tabIndex=0;td.setAttribute('role','button');td.setAttribute('aria-label',`${row.label}, ${table.columns[index]}: ${displayed}. View source.`);td.dataset.sourceType=cell.reportType;td.dataset.sourcePage=cell.sourcePage;}
      tr.append(td);
    });
    tbody.append(tr);
  });
  tableNode.append(thead, tbody);
  if (narrow) {
    // Keep the table accessible on engines that drop semantics for CSS grids.
    tableNode.setAttribute("role","table");
    for (const group of [thead,tbody]) {
      group.setAttribute("role","rowgroup");
      for (const r of group.rows) {
        r.setAttribute("role","row");
        for (const cell of r.cells) if (cell.tagName === "TH") cell.setAttribute("role", group === thead ? "columnheader" : "rowheader");
      }
    }
  }
  wrap.append(tableNode);
  return wrap;
}

function sourceTableDetails(table, report) {
  const details = make("details", "argus-table-details");
  details.open = /growth$/.test(table.id);
  const summary = make("summary");
  const left = make("div");
  left.append(make("strong", "", table.title), make("span", "", `${table.rows.length} rows`));
  summary.append(left, sourcePill(report, table.sourcePage));
  const wrap=renderTable(table,report);
  details.append(summary,wrap);linkPeriodHeadings(details,[wrap.querySelector('table')]);
  return details;
}

function pdfLink(report, page, label) {
  const button = sourcePill(report,page);
  button.textContent = label;
  button.classList.add("argus-pdf-link");
  button.setAttribute("aria-label", label + " · " + report.label + (page ? " · page " + page : ""));
  return button;
}

function reportCard(title, report, extra = []) {
  const card = make("article", "argus-target-card");
  const top = make("div", "argus-target-card-top");
  const name = make("div", "argus-target-type", title);
  if (report.reportDate) name.append(make("span","argus-asof"," " + report.reportDate));
  top.append(name, pdfLink(report, report.sourcePage, "Open PDF"));
  card.append(top);
  const main = make("div", "argus-target-main");
  const rating = make("div");
  rating.append(make("small", "", "Rating"), make("strong", "argus-rating argus-rating-" + String(report.rating || "").toLowerCase(), valueOrDash(report.rating)));
  main.append(rating);
  const field = (label, key) => {
    const item = make("div"), value = make("strong");
    quotedValue(value,valueOrDash(report[key]),report.type,report.factEvidence?.[key],{reportDate:report.reportDate});
    item.append(make("small","",label),value);
    return item;
  };
  main.append(field(report.type === "argus-options" ? "Quoted target" : "Price target","targetPrice"),field("Report price","currentPrice"));
  if (report.rating || report.targetPrice != null || report.currentPrice != null) card.append(main);
  if (report.type === "argus-analyst") {
    const ratios = make("div","argus-valuation-line");
    for (const [label, key] of [["Current FY P/E","currentFyPe"],["Price / sales","priceSales"],["Price / book","priceBook"]]) {
      if (report[key] != null && report[key] !== "") ratios.append(field(label,key));
    }
    if (ratios.childElementCount) card.append(ratios);
  }
  const sub = make("div", "argus-target-sub");
  extra.filter(Boolean).forEach(item => sub.append(make("span","",item)));
  if (sub.childElementCount) card.append(sub);
  return card;
}

function renderForecasts(report) {
  if (!report) return null;
  const section = make("section", "argus-section argus-priority-section");
  section.id = "argus-forecasts";
  const charts = Object.entries(report.marketData || {}).filter(([,t]) => t?.rows?.length);
  if (!charts.length) return null;
  for (const [kind, table] of charts) {
    const quarter = kind === "quarterly";
    const block = make(quarter ? "details" : "div", "argus-forecast-trend");
    const header = make(quarter ? "summary" : "div", "argus-chart-heading");
    if (quarter) { block.open = true; block.id = "argus-quarters"; }
    const title = make("h2", "", quarter ? "Quarterly figures" : "Annual figures");
    if (table.fiscalYearEnd) title.append(make("small","", "FY ends " + table.fiscalYearEnd));
    header.append(title, pdfLink(report,table.sourcePage,table.sourcePage ? "PDF p. " + table.sourcePage : "Open PDF"));
    block.append(header, renderTable(table,report,true));
    section.append(block);
  }
  const quarters = section.querySelector("details");
  addYearFocus(section,quarters || section.firstElementChild);
  const control = section.querySelector('.year-focus-control');
  if (control && !quarters) section.append(control);
  if (control) control.querySelector('.metric-reader-trigger').textContent = "By metric";
  const notes = new Set(charts.map(([,table]) => table.note).filter(Boolean));
  for (const note of notes) section.append(make("p","section-description argus-chart-note",note));
  return section;
}

function renderRevisions(report) {
  if (!report?.forecastUpdates?.length) return null;
  const section = make("section","argus-section");
  section.id = "argus-revisions";
  section.append(sectionHeading("", "Guidance & revisions", ""));
  const grid = make("div", "argus-forecast-grid");
  const more = make('details', 'argus-source-text');
  more.append(make('summary', '', `More outlook statements (${Math.max(0, report.forecastUpdates.length - 4)})`));
  const updates = [...report.forecastUpdates].sort((a, b) => Number(b.revision) - Number(a.revision));
  updates.forEach((item, index) => {
    const card = make("article", "argus-forecast-card");
    card.append(make("span", "argus-card-label", item.label), make("p", "argus-forecast-statement", item.value));
    if (item.comparison) card.append(make("p", "", item.comparison));
    card.append(sourcePill(report, item.sourcePage));
    if (index < 4) grid.append(card); else more.append(card);
  });
  section.append(grid);
  if (report.forecastUpdates.length > 4) section.append(more);
  return section;
}

function renderAnalyst(bundle) {
  const report = bundle.analyst;
  if (!report || (!report.notes?.length && !report.sections?.some(item => item.found))) return null;
  const section = make("section", "argus-section");
  section.id = "argus-analyst";
  section.append(sectionHeading("", "Analyst commentary", "", report));

  if (report.notes?.length) {
    const notes = make("article", "argus-notes-card");
    const titleRow = make("div", "argus-card-title-row");
    titleRow.append(make("div", "", "Analyst's notes"), sourcePill(report, report.sourcePage));
    notes.append(titleRow);
    appendHighlights(notes, report.notes);
    section.append(notes);
  }

  const sectionGrid = make("div", "argus-narrative-grid");
  report.sections.filter((item) => item.found).forEach((item) => {
    const details = make("details", "argus-narrative-card");
    if (["investmentThesis", "valuation", "managementRisks"].includes(item.id)) details.open = item.id === "investmentThesis";
    const summary = make("summary");
    const summaryCopy = make("div");
    summaryCopy.append(make("strong", "", item.title));
    if (item.highlights.length) summaryCopy.append(make("span", "", `${item.highlights.length} extracted highlights`));
    summary.append(summaryCopy, sourcePill(report, item.page));
    const body = make("div", "argus-narrative-body");
    appendHighlights(body, item.highlights);
    const sourceDetails = make("details", "argus-source-text");
    sourceDetails.append(make("summary", "", "Read captured source text"), make("p", "", item.body));
    body.append(sourceDetails);
    details.append(summary, body);
    sectionGrid.append(details);
  });
  section.append(sectionGrid);
  return section;
}

function a6Card(report) {
  return reportCard("Argus A6 Quantitative",report,[report.ratingSince && "Rating since " + report.ratingSince]);
}

function renderA6(bundle) {
  const report = bundle.a6;
  if (!report) return null;
  const section = make("section", "argus-section");
  section.id = "argus-a6";
  section.append(sectionHeading("", "A6 quantitative analysis", ""));
  if (bundle.analyst) section.append(a6Card(report));

  const scores = make("div", "argus-score-grid");
  report.scores.forEach((item) => {
    const card = make("article", "argus-score-card");
    const score = item.score || "—";
    card.append(make("span", `argus-score argus-score-${score.toLowerCase()}`, score), make("strong", "", item.label));
    const definitions = {
      Industry: "Earnings revisions, conviction, performance, and industry weighting.",
      Management: "Consistency of growth and financial strength.",
      Safety: "Liquidity, yield, market cap, leverage, and beta.",
      "Financial Strength": "Balance-sheet debt and liquidity ratios.",
      Growth: "Normalized earnings estimates and sales trends.",
      Value: "P/E, P/S, trend lines, and DCF valuation."
    };
    card.append(make("p", "", definitions[item.label] || "Argus A6 factor."));
    scores.append(card);
  });
  section.append(scores);
  addKeyValueGrid(section, [
    { label: "Target upside", value: report.targetUpside },
    { label: "Market cap", value: report.marketCap },
    { label: "Dividend", value: report.dividend },
    { label: "Yield", value: report.yield },
    { label: "Beta", value: report.beta },
    { label: "Sector", value: report.sector },
    { label: "Industry", value: report.industry },
    { label: "13F total", value: report.ownership?.total13F },
    { label: "Shares outstanding", value: report.ownership?.outstanding }
  ], "argus-kv-grid argus-a6-kv-grid");

  if (report.peerRows.length) {
    const peerBlock = make("div", "argus-subsection");
    peerBlock.append(make("h3", "", "Peer comparison"), make("p", "section-description", "The peer table stays tied to the A6 report date and its own dataset."));
    const table = { columns: ["Company", "Price", "Market cap", "5Y EPS growth", "Current FY P/E", "Net margin", "1Y EPS growth", "Rating"], rows: report.peerRows.map((row) => ({ label: row.ticker, values: [row.company, row.price, row.marketCap, row.growth5y, row.pe, row.netMargin, row.growth1y, row.rating] })) };
    peerBlock.append(renderTable(table));
    section.append(peerBlock);
  }

  const sectorItems = report.sectorSections.filter((item) => item.found);
  if (sectorItems.length) {
    const sectorDetails = make("details", "argus-sector-details");
    const summary = make("summary");
    summary.append(make("div", "", "Sector & industry context"), sourcePill(report, sectorItems[0]?.page));
    const content = make("div", "argus-sector-grid");
    sectorItems.forEach((item) => {
      const card = make("article", "argus-sector-card");
      card.append(make("h3", "", item.title));
      appendHighlights(card, item.highlights);
      content.append(card);
    });
    sectorDetails.append(summary, content);
    section.append(sectorDetails);
  }
  return section;
}

function metricRows(strategy) {
  return [
    ["Stock / underlying price", strategy.stockPrice],
    ["Sold call expiration", strategy.soldCallExpiration],
    ["Sold call strike", strategy.soldCallStrike],
    ["Sold call bid", strategy.soldCallBid],
    ["Net debit", strategy.netDebit],
    ["Break-even", strategy.breakEven],
    ["Downside protection", strategy.downsideProtection],
    ["Downside protection %", strategy.downsideProtectionPercent ? `${strategy.downsideProtectionPercent}%` : null],
    ["Assigned return", strategy.assignedReturnPercent ? `${strategy.assignedReturnPercent}%` : null],
    ["Annualized assigned return", strategy.annualizedAssignedReturnPercent ? `${strategy.annualizedAssignedReturnPercent}%` : null],
    ["Duration", strategy.durationDays ? `${strategy.durationDays} days` : null],
    ["Risk ranking", strategy.riskRanking],
    ["Risk label", strategy.riskLabel]
  ];
}

function strategyCard(strategy, report, diagonal = false) {
  const card = make("article", "argus-option-card");
  const head = make("div", "argus-option-head");
  const title = make("div");
  title.append(make("span", "argus-card-label", diagonal ? "Higher-complexity strategy" : "Income strategy"), make("h3", "", strategy.name));
  head.append(title, sourcePill(report, report.sourcePage));
  card.append(head);
  if (diagonal) {
    addKeyValueGrid(card, [
      { label: "Bought call ask", value: strategy.boughtCallAsk },
      { label: "Long call expiry", value: strategy.boughtCallExpiration },
      { label: "Long call strike", value: strategy.boughtCallStrike }
    ], "argus-option-leg-grid");
  }
  const table = make("div", "argus-option-metrics");
  const metricStrategy = diagonal ? { ...strategy, stockPrice: report.currentPrice } : strategy;
  metricRows(metricStrategy).filter(([, value]) => value).forEach(([label, value]) => {
    const row = make("div");
    row.append(make("span", "", label), make("strong", "", value));
    table.append(row);
  });
  card.append(table);
  if (strategy.riskDiscussion) {
    const risk = make("details", "argus-option-risk");
    risk.append(make("summary", "", "Risk discussion"), make("p", "", strategy.riskDiscussion));
    card.append(risk);
  }
  return card;
}

function renderOptions(bundle) {
  const report = bundle.options;
  if (!report) return null;
  const section = make("section", "argus-section argus-options-section");
  section.id = "argus-options";
  section.append(sectionHeading("Options", "Strategy report", "Returns below refer to the option strategies.", report));
  if ((bundle.analyst || bundle.a6) && (report.targetPrice != null || report.currentPrice != null || report.rating)) {
    section.append(reportCard("Argus Options",report));
  }
  if (report.summaryHighlights.length) {
    const summary = make("article", "argus-options-summary");
    summary.append(make("h3", "", "Strategy summary"));
    appendHighlights(summary, report.summaryHighlights);
    section.append(summary);
  }
  const grid = make("div", "argus-option-grid");
  grid.append(strategyCard(report.coveredCall, report, false), strategyCard(report.diagonalSpread, report, true));
  section.append(grid);
  if (report.strategyComparison) {
    const compare = make("details", "argus-strategy-compare");
    compare.open = true;
    compare.append(make("summary", "", "Argus strategy comparison by expiration price"), make("p", "argus-source-block", report.strategyComparison));
    section.append(compare);
  }
  if (report.opinion) {
    const opinion = make("details", "argus-strategy-compare");
    opinion.append(make("summary", "", "Argus opinion from the options report"), make("p", "argus-source-block", report.opinion));
    section.append(opinion);
  }
  return section;
}

function renderSourceTables(report, id) {
  if (!report) return null;
  const shown = new Set(Object.values(report.marketData || {}).map(t => t?.id));
  const tables = report.tables.filter(table => !shown.has(table.id));
  if (!tables.length) return null;
  const section = make("section", "argus-section argus-history");
  section.id = id;
  section.append(sectionHeading("",report.type === "argus-a6" ? "A6 financial history" : "Financial history","",report));
  const list = make("div", "argus-source-table-list");
  tables.forEach(table => list.append(sourceTableDetails(table,report)));

  // The per-year overview spans only tables from this particular original.
  // A heading inside a table still opens just that table's own period sheet.
  const originals = [...list.querySelectorAll('table[data-series-group]')];
  const annual = [...sourcePeriods(originals).periods.values()].filter(p => p.annual)
    .sort((a,b) => a.year.localeCompare(b.year,undefined,{numeric:true}));
  if (annual.length) {
    const chooser = make("div","argus-history-years");
    chooser.setAttribute("role","group");
    chooser.setAttribute("aria-label","Read a full year from the " + report.label);
    for (const period of annual) {
      const button = make("button","",period.year);
      button.type = "button";
      button.setAttribute("aria-haspopup","dialog");
      button.setAttribute("aria-label",period.label + " · All financial tables · " + report.label);
      const head = period.sections.values().next().value[0].head;
      button.onclick = () => section.dispatchEvent(new section.ownerDocument.defaultView.CustomEvent("reader:read-period",{
        bubbles:true, detail:{tables:originals, head, trigger:button}
      }));
      chooser.append(button);
    }
    section.append(make("p","section-description","Choose a year to see its figures across all tables."),chooser);
  }
  section.append(list);
  return section;
}

function renderCoverage(bundle) {
  const section = make("section", "argus-quality-panel");
  section.id = "argus-capture";
  const copy = make("div");
  copy.append(make("span", "section-kicker", "PDF source capture"), make("h2", "", `${bundle.completeness.found} of ${bundle.completeness.expected} Argus checks captured`), make("p", "", "These checks cover the data extracted from the open PDFs."));
  const score = make("div", "argus-quality-score");
  score.append(make("strong", "", String((bundle.captureIssues?.length || 0) + bundle.completeness.expected - bundle.completeness.found)), make("span", "", "items to review"));
  section.append(copy, score);
  const checks = make("div", "argus-check-grid");
  bundle.completeness.checks.forEach((item) => checks.append(make("span", item.found ? "argus-check-pass" : "argus-check-missing", `${item.found ? "✓" : "!"} ${item.label}`)));
  section.append(checks);
  for (const item of bundle.captureIssues || []) section.append(make('p', 'argus-capture-note', `${item.reportType} · Page ${item.sourcePage} · ${item.metric || item.section || 'Table'}: ${item.reason}${item.rawValues?.length ? ' Source values: ' + item.rawValues.join(' · ') : ''}`));
  return section;
}

function renderTools(bundle, onToast) {
  const details = make("details", "report-tools argus-tools");
  const summary = make("summary");
  const left = make("div");
  left.append(make("span", "section-kicker", "Optional actions"), make("strong", "", "Report tools"));
  summary.append(left, make("span", "report-tools-summary", "Print, save or copy"));
  const actions = make("div", "report-tools-actions");
  const print = make("button", "quiet-button", "Print");
  print.type = "button";
  print.addEventListener("click", () => window.print());
  const save = make("button", "quiet-button", "Save text");
  save.type = "button";
  save.addEventListener("click", () => {
    const blob = new Blob([buildArgusPlainTextSummary(bundle)], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    const name = (bundle.ticker || bundle.title || "argus-report").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    anchor.href = url;
    anchor.download = `${name || "argus-report"}-argus-summary.txt`;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    onToast?.("Argus summary saved");
  });
  const copy = make("button", "primary-button", "Copy summary");
  copy.type = "button";
  copy.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(buildArgusPlainTextSummary(bundle));
      onToast?.("Argus summary copied");
    } catch {
      onToast?.("Could not copy the summary");
    }
  });
  actions.append(print, save, copy);
  details.append(summary, actions);
  return details;
}

function reportNavigation(root) {
  const nav = make("nav","argus-nav");
  nav.setAttribute("aria-label","Argus report sections");
  // Populate the jump list from sections that exist in this report only.
  const picker = make("select","argus-section-picker");
  picker.setAttribute("aria-label","Jump to a report section");
  const placeholder = make("option","","More"); placeholder.value = ""; picker.append(placeholder);
  const links = new Map();
  const chapters = [
    ["argus-targets", "Ratings & valuation"],
    ["argus-forecasts", "Forecasts", "Forecasts"],
    ["argus-quarters", "Quarterly figures"],
    ["argus-source-data", "Financial history", "History"],
    ["argus-overview", "Key facts", "Key facts"],
    ["argus-revisions", "Guidance & revisions", "Revisions"],
    ["argus-analyst", "Analyst commentary", "Notes"],
    ["argus-a6", "A6 quantitative analysis", "A6"],
    ["argus-a6-history", "A6 financial history"],
    ["argus-options", "Options", "Options"],
    ["argus-sources", "Source PDFs"],
    ["argus-capture", "Source checks"]
  ];
  const primary = chapters.filter(([id,,name]) => name && root.querySelector("#" + id))
    .filter(([id]) => id !== "argus-overview" || !root.querySelector("#argus-revisions") || !root.querySelector("#argus-source-data"))
    .slice(0,3).map(([id]) => id);
  for (const [id,label,short] of chapters) {
    if (!root.querySelector("#"+id)) continue;
    const link = make("a",short ? "chapter" : "picker-only",short || label);
    if (primary.includes(id)) link.classList.add("quick-chapter");
    if (id === "argus-forecasts") link.classList.add("phone-jump");
    link.href = "#" + id;
    nav.append(link);
    links.set(id,link);
    const option = make("option","",label); option.value = id; picker.append(option);
  }
  picker.onchange = () => {
    const link = links.get(picker.value);
    picker.value = "";
    if (link) link.click();
  };
  nav.append(picker);
  return nav;
}

export function renderArgusReport(root, bundle, { onToast } = {}) {
  clear(root);
  root.classList.add("argus-report");
  const { analyst, a6, options } = bundle;
  const targetSection = make("section","argus-target-section");
  targetSection.id = "argus-targets";
  targetSection.setAttribute("aria-label","Rating, target and valuation");
  if (bundle.title) targetSection.append(make("h2","argus-issuer",bundle.title));
  if (analyst) {
    const extra = [analyst.priorTarget && "Previous target " + analyst.priorTarget, analyst.analyst && "Analyst: " + analyst.analyst];
    targetSection.append(reportCard("Argus Analyst",analyst,extra));
  } else if (a6) targetSection.append(a6Card(a6));
  else if (options) targetSection.append(reportCard("Argus Options",options));
  root.append(targetSection);
  // Each PDF is useful on its own. Only show documents the reader can open.
  const single = bundle.reports.length === 1;
  const sourceSet = make("section", "argus-source-set" + (single ? " is-single" : ""));
  sourceSet.id = "argus-sources";
  sourceSet.setAttribute("aria-label", "Argus source PDFs");
  const sourceSetHeading = make("div", "argus-source-set-heading");
  sourceSet.append(sourceSetHeading);
  const sourceList = single ? sourceSetHeading : make("div", "argus-source-set-grid");
  if (!single) {
    sourceSetHeading.append(make("div", "", "Argus reports"));
    if (bundle.reports.length === 2) sourceList.classList.add("is-pair");
    sourceSet.append(sourceList);
  }
  for (const [report, shortName] of [[bundle.analyst, "Analyst"], [bundle.a6, "A6 Quant"], [bundle.options, "Options"]]) {
    if (!report) continue;
    const card = make("button", "argus-source-set-card is-loaded");
    card.type = "button";
    card.dataset.sourceType = report.type;
    card.dataset.sourcePage = "1";
    card.setAttribute("aria-label", `Open ${report.label} PDF${report.reportDate ? " · " + report.reportDate : ""}`);
    const copy = make("span");
    copy.append(make("strong", "", single ? "Argus " + report.label : shortName));
    if (report.reportDate) copy.append(make("em", "", report.reportDate));
    const action = make("span", "argus-source-set-status", "Open PDF");
    if (single) copy.append(action);
    else card.append(action);
    card.append(copy);
    sourceList.append(card);
  }
  const warnings = make("div","argus-notices");
  if(bundle.listingNote)warnings.append(make("p","source-page-gap",bundle.listingNote));
  for(const r of bundle.reports||[]){const gap=missingPageNote(r.textCoverage);if(gap){const note=make('p','source-page-gap',r.label+': '+gap);note.append(sourcePill(r,r.textCoverage.missingPages[0]));warnings.append(note);}}
  if (warnings.childElementCount) root.append(warnings);
  if (!single && bundle.latestPrice != null) sourceSet.append(make("p", "argus-source-price", `Reported price: ${bundle.latestPrice} · ${bundle.latestPriceSource}${bundle.latestPriceReportDate ? ` · Report dated ${bundle.latestPriceReportDate}` : " · Report date not captured"}`));

  const charts = renderForecasts(analyst);
  if (charts) root.append(charts);
  const history = renderSourceTables(analyst || a6, "argus-source-data");
  if (history) root.append(history);
  if (bundle.analyst) {
    const snapshot = make("section", "argus-section argus-overview-section");
    snapshot.id = "argus-overview";
    snapshot.append(sectionHeading("", "Key facts", "", bundle.analyst));
    const snapshotFields = [
      ...(bundle.analyst.horizonRatings || []).map(fact => ({ label: fact.metric, value: fact.raw, proof: fact })),
      { label: "Financial strength", key:'financialStrengthRating', value: bundle.analyst.financialStrengthRating, emphasis: true },
      { label: "Sector rating", key:'sectorRating', value: bundle.analyst.sectorRating },
      { label: "Market cap", key:'marketCap', value: bundle.analyst.marketCap },
      { label: "Revenue", key:'revenueTtm', value: bundle.analyst.revenueTtm },
      { label: "After-tax income", key:'afterTaxIncome', value: bundle.analyst.afterTaxIncome },
      { label: "Prior FY P/E", key:'priorFyPe', value: bundle.analyst.priorFyPe },
      { label: "Book value / share", key:'bookValuePerShare', value: bundle.analyst.bookValuePerShare },
      { label: "Debt / capital", key:'debtCapital', value: bundle.analyst.debtCapital },
      { label: "Current ratio", key:'currentRatio', value: bundle.analyst.currentRatio },
      { label: "ROE", key:'roe', value: bundle.analyst.roe },
      { label: "Net margin", key:'netMargin', value: bundle.analyst.netMargin },
      { label: "1Y EPS growth forecast", key:'epsGrowth1y', value: bundle.analyst.epsGrowth1y },
      { label: "5Y EPS growth forecast", key:'epsGrowth5y', value: bundle.analyst.epsGrowth5y },
      { label: "1Y dividend growth forecast", key:'dividendGrowth1y', value: bundle.analyst.dividendGrowth1y },
      { label: "Dividend", key:'dividend', value: bundle.analyst.dividend },
      { label: "Dividend yield", key:'yield', value: bundle.analyst.yield },
      { label: "Beta", key:'beta', value: bundle.analyst.beta },
      { label: "Institutional ownership", key:'institutionalOwnership', value: bundle.analyst.institutionalOwnership }
    ];
    const factGroups = make('div', 'research-fact-groups');
    const groups = [
      ['Earnings & growth', item => /Revenue|income|margin|EPS|ROE/i.test(item.label)],
      ['Valuation & dividends', item => /P\/E|Price \/|Book value|dividend|Market cap/i.test(item.label)],
      ['Ratings & financial position', () => true]
    ];
    const assigned = new Set();
    for (const [title, matches] of groups) {
      const group = make('section', 'research-fact-group');
      group.append(make('h3', '', title));
      const list = make('dl', 'research-fact-list');
      snapshotFields.forEach((item, index) => {
        if (assigned.has(index) || !matches(item)) return;
        assigned.add(index);
        if (item.value === null || item.value === undefined || item.value === '') return;
        const row = make('div', 'research-fact-row');
        const field=make('dd');quotedValue(field,item.value,bundle.analyst.type,item.proof || bundle.analyst.factEvidence?.[item.key],{reportDate:bundle.analyst.reportDate});
        row.append(make('dt','',item.label),field);
        list.append(row);
      });
      if (list.children.length) { group.append(list); factGroups.append(group); }
    }
    snapshot.append(factGroups);
    if (factGroups.childElementCount) root.append(snapshot);
  }
  const revisions = renderRevisions(analyst);
  if (revisions) root.append(revisions);
  const notes = renderAnalyst(bundle);
  if (notes) root.append(notes);
  const quant = renderA6(bundle);
  if (quant) root.append(quant);
  if (analyst && a6) {
    const quantHistory = renderSourceTables(a6,"argus-a6-history");
    if (quantHistory) root.append(quantHistory);
  }
  const strategies = renderOptions(bundle);
  if (strategies) root.append(strategies);
  root.append(sourceSet, renderCoverage(bundle), renderTools(bundle, onToast));
  (warnings.childElementCount ? warnings : targetSection).after(reportNavigation(root));
  root.append(make("aside","disclaimer argus-disclaimer","Ratings, targets and estimates are from the dated Argus reports. Prices are not live."));
}
