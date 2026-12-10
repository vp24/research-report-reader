# Read first for the next change

All web pickers are native controls. The startup script keeps the latest file choice or drop in memory until the reader is ready. A focus event can recover a selection when Files returns without a change event. The Argus and Morningstar dialogs own their pickers; opening or cancelling one does not lock the workspace.

A phone-saved Morningstar Equity Analyst Report used the existing desktop table layout. Keep the same parser for both. Match dated Bulls Say and Bears Say headings and their bullet column in morningstar-layout.js. A peer grid can interrupt a bullet. Require its printed end and the next dated section before joining text. The cover rating and peer ratings can show different times for the same company. Keep those timestamps local to their own fields. The model date and current and prior revision dates can also differ.

Treat a standalone Argus document as complete. Keep the optional Combine PDFs action; only display sources actually present. The recommendation grid prints unselected alternatives as well as the active choice, so a text-only first match is not evidence of a rating. Preserve the separate prior figures for management guidance and analyst estimates.

Positioned table rows carry per-cell validation. If a collision is confined to one printed column, keep the other clearly anchored values and their precise source bounds; numbers outside the grid require row-level review. Current and previous revision cells carry their own validation in the short view, full tables, phone views and text export.

Current release: 4.17.0, session-only static website. This supersedes v4.3's
Node/SQLite account-and-library architecture at the user's explicit request.
The user wants a simple public link, free/cheap hosting, phone and desktop use,
and no programmer setup for readers. Long-term report saving is no longer needed.

Project source: [vp24/research-report-reader](https://github.com/vp24/research-report-reader), branch **main**. Start future changes from the current repository. Deploy the website ZIP from a successful build, or package the public directory locally.

## Architecture

- public/index.html: shell; public/reader/boot.js: startup and session lifecycle.
- session-api.js: in-memory Map of PDF originals, metadata and comparison
  snapshots; public desktopApi shape retained for the renderer. No network or
  storage APIs. Stable entry IDs survive bundle updates; exact unordered sets of file-content hashes deduplicate imports.
- session-reading.js: match complementary Argus sources using content identity, printed ticker, issuer and exchange. Never replace editions or guess between matches. Retain a bounded set of verified parsed models in tab memory only. Library ratings, targets and dates must belong to one source.
- related-argus.js: accessible attach/open-separately choice showing source types and dates; require a choice when multiple editions match.
- renderer.js: reading UI; remembers section position, open details, fiscal year, table and actuals toggle per report in RAM. A new report starts with every year.
- argus-results.js and argus-reading.css: the mobile Analyst report comes first. Keep one set of cells for narrow period rows and wide metric rows. The history buttons group tables by original PDF, never by matching year alone. Only offer jumps for present sections.
- reading-tools.js: local horizontal table navigation and visible column labels. Only use a default forecast scroll when an adjacent actual and forecast are identified by the source; never derive periods from today or the company.
- priority-sections.js: merge compatible Morningstar continuations without mixing currencies, model dates, accounting bases, fiscal year ends, or conflicting values. Keep each cell’s page.
- headline-evidence.js and quoted-value.js: match printed labels to values and dates; link only when a page is known.
- metric-reader.js: reads the very same rendered source cells vertically, with exact raw figures, source PDFs and phone Back. No report values enter history or storage.
- period-reader.js and reading-cell.js: open the exact printed fiscal column. Use the existing cell and PDF evidence for both reading directions. Keep revisions, conflicting editions, horizons and per-row types separate. A historical period sheet is scoped to its specific source table. Never synthesize annual figures, or turn summary, peer or undated columns into fiscal years.
- year-focus.js: filter the rendered cells without mutating the underlying model or export.
- pdf-document.js: distinguish actual text from generated page markers; flag unreadable pages and keep the original available.
- argus-import.js: stage 1–3 sources, validate, then open; add other types later.
- report-comparison.js: source/basis/period-aware comparisons within this tab.
- cell-evidence.js: bounds from printed tokens, per-period chart alignment, and explicit value / row / page precision. Never infer an exact value location from a header.
- source-viewer.js: highlight the applicable printed figure, row or page and center it at the selected zoom.
- parser.js, argus-parser.js, argus-source.js, morningstar-layout.js,
  layout-tables.js, financial-data.js, display-values.js: existing accuracy logic.
- public/_headers, _redirects: Cloudflare Pages static deployment configuration.
- sw.js: generic offline page only, no cached reports.
- dev-server.mjs: localhost static preview with matching security headers;
  never deploy it as a required server.

## Product invariants

Keep highlighted financial fields together near the top, with all source years.
Keep actual/forecast, GAAP/adjusted, estimate/guidance/consensus, Analyst/A6/Options
separate, including their own report and model dates, units, original labels and
analyst reasoning. Do not add investment recommendations or invented numbers.
Use format-based parsing; regression companies are examples, not special cases.
Professional minimal UI, no duplicate summary panels or marketing copy.

## Session lifecycle

Refresh, closing, navigation away or Clear session clears reports. pagehide clears
state even for Back/Forward caching. beforeunload warns when the browser permits.
Async imports carry a generation token so clearing cannot revive pending data.
Source viewer and comparison state reset with the session. Every opened PDF copy
is separate from the stored original to survive worker buffer transfers.
Only explicit Save text summary downloads are retained by the visitor.

## Verify efficiently

Read VALIDATION.md. Run npm test for state/value/comparison changes; use the
reading/browser suites when changing the UI or import flow. Source changes need
source regressions and the private corpus. Do not include paid PDFs or QA images
in public assets. A generated public-domain test fixture exercises PDF extraction and the actual browser. PDF.js is bundled; the parser changes are documented in CHANGELOG.md.
No live deployment has been performed. START-HERE.txt is the publisher workflow.

## Next highest value
Test an actual iPhone/Safari and Android browser on the published HTTPS link. Exercise the OS picker, wide table, original PDF and tab lifecycle. Then prioritize one unfamiliar layout with a reported discrepancy. Add a synthetic test publicly and comparison data to the private manifest; change the parser only with evidence. Maintain source fidelity before adding features.
