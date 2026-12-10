# 4.17.0 — December 10, 2026

- Restore complete Morningstar Bulls Say and Bears Say lists when a sidebar or competitor table interrupts the reading order. Include the source pages in the reader and text summary.
- Link the dated cover rating to its printed stars. Show dated competitor ratings as star counts and keep each timestamp separate.
- Show the currency and scale on discounted cash flow rows in the full table and export. Keep share counts and per-share amounts distinct.

# 4.16.0 — December 9, 2026

- Lead with the Argus Analyst rating, target, report price and valuation, then the annual and quarterly figures. Move document management and optional desktop reports below the main reading flow.
- On phones, show a period per row for charts with one or two measures. Keep the original year and quarter labels, estimate markings, links and fiscal-year filter.
- Read a historical year across the tables in one original PDF. Use the section menu to jump to commentary, revisions, additional sources or source checks when present. Options quotations stay separate from Analyst and A6 targets.

# 4.15.0 — December 9, 2026

- A single Argus PDF opens as a standalone report. Show only the sources actually selected, with direct access to the dated PDF. Combine PDFs is optional and keeps the reports separate.
- Keep company guidance distinct from an analyst revision that cites the guidance as context. Surface explicit comparisons first and keep the original excerpts, pages and other statements.
- Separate analyst notes when a bullet occupies its own line. Read time-specific recommendations from a clearly marked cell in the original PDF; never use the first printed alternative as the selected rating.

# 4.14.0 — December 6, 2026

- Choosing or dropping a file before startup finishes now opens the last selection exactly once. Leaving first discards it. The Morningstar shortcuts use native file choosers, and cancelling leaves the report usable. Returning from Files can recover a second report even without a change event.
- Keep independently aligned Morningstar and Argus years visible when two values collide in another column. Flag the uncertain field, including just one side of a forecast revision, in tables, single-period and metric views, and exports. If a number falls outside the grid, keep the whole row for source review.
- Separate “unadjusted” from “adjusted” and preserve explicit minus signs in Argus excerpts. Parentheses alone in narrative prose do not establish a loss.

# 4.13.0 — December 4, 2026

- The native file button and the whole first-screen box open the picker. A nearby help link opens the reader outside an embedded browser. Where supported, a second system chooser is available.
- Argus file selection lives inside its dialog. Canceling no longer leaves the importer waiting for a hidden control. Both pickers handle native input/change events without importing twice.
- Show the selected filename while loading. Local deployment folders and failed startup show a working website link instead of an inactive picker. Install/share and comparison are optional for import.

# 4.12.0 — December 1, 2026

- Start with a single native PDF picker on phone or desktop. The desktop drop area, short file guide and session notice replace duplicate import buttons and the empty library. Report navigation appears when there is a report to read.
- Load the reader and PDF engine only when opening a file or using the staged Argus importer. A selection made before JavaScript finishes loading is retained in the tab. Report progress and recoverable errors appear by the picker.
- Opening a report puts keyboard focus on its title. Cancelling the Argus guide or clearing the last report returns to the relevant control.

# 4.11.0 — December 1, 2026

- Tap a fiscal year or quarter heading to read the figures for that period vertically. Morningstar shows the priority groups and dated revisions together. Argus separates annual and quarterly figures; a historical header opens only its Analyst or A6 table. Tables still open with all years, and the existing metric view still shows the full series.
- The period view names the company, source, and report date. Values open their original evidence; Back returns to the same period and then the same place in the table. The evidence panel now names the source table when it is recorded.
- Recognize a company and symbol printed in parentheses directly under the Morningstar masthead and followed by a cover field, even when the downloaded file has a generic name.
- Preserve the printed value and accounting or forecast context even if there is no page to link. No new calculations, accounts, uploads or persistent storage.

# 4.10.0 — November 30, 2026

- Add an Argus PDF from the ordinary file picker. Related sources can be attached to the open company report or kept separate. A renamed copy does not create a duplicate. Different editions of the same source never replace one another; if several entries could match, choose between their dated originals.
- Reopening a recently read report in the same tab reuses its verified figures and restores the reading position. Attachments, units, historical and forecast years, and PDF evidence stay intact. Clear session releases the saved reads.
- Keep sidebar ratings, targets and dates together by source. If deliberately grouped originals name the same issuer and ticker but print different exchanges, show those exact listings in the reader and its text export.

# 4.9.0 — November 30, 2026

- On a phone, wide priority tables open at the boundary between actuals and estimates when the source identifies both. All years remain accessible. Tap a metric name to read every reported period; overlapping model editions retain their dates, page labels and warnings.
- Show Argus forecasts before secondary facts when forecasts exist. With no forecasts, lead with the available facts. Each target stays beside its own source price, and Find can locate quoted figures.
- Restore the reading position and year selection when switching reports in the same tab. A fresh report starts with actuals and estimates even if the previous one was filtered. Nothing is saved after the session.
- The parser and PDF engine are unchanged.

# 4.8.0 — November 26, 2026

- Open a downloaded report from the phone’s file picker in one tap, including a single Argus file or several for one company. Guided import and attaching additional Argus sources remain available.
- Read a single Morningstar or Argus forecast metric vertically, including every source period regardless of the table’s year filter. Current and prior revisions, units, missing and ambiguous values and printed sources stay separate.
- Jump to forecasts; go from a figure to the original PDF and back without leaving the session. The welcome screen now offers an optional home-screen shortcut and can share just the public website link.
- Add touch-browser checks with iPhone/WebKit and Android/Chromium profiles. No change to extraction rules, storage or hosting.

# 4.7.0 — November 25, 2026

- An unreadable Argus chart label no longer removes valid annual totals or the other quarters. A duplicate in one period cannot fill a gap in another. Conflicts and missing captures remain distinct from a printed zero or N/A in the reader and text export.
- Quarters with no reliable actual/estimate indication retain their numbers but are left unclassified. A previously unseen bar color in a mixed year is not enough to call the value actual.
- Tapping a measured Morningstar or Argus figure brings its printed value into view, including on a zoomed phone. Current and previous revisions retain separate positions. The viewer identifies row or page evidence explicitly when it cannot locate a precise value.

# 4.6.0 — November 25, 2026

- Morningstar priority tables retain later years when sections repeat on another page. Current and previous revisions keep their original dates, pages and values. Incompatible scales, editions and conflicting rows remain separate.
- Each Morningstar price and fair-value estimate can show its own printed date. Confirmed figures link to their source; an explicit moat of None, an unreadable value and a printed missing marker remain distinct.
- Argus summary values use paired labels instead of picking the first amount in a historical series. Conflicting scalar values are flagged; the original A6 and Analyst targets are individually verifiable.
- All years still open by default. The optional fiscal-year selector keeps the annual and quarterly periods, both halves of revisions and the full text export intact.
- Imports distinguish a scan from an unrelated file or an unreadable download. A report with a page containing no selectable text includes a link to inspect that page.

# 4.5.0 — November 24, 2026

- **Morningstar:** The priority section of copied and downloaded summaries now includes every source period, the source unit and page, and current/prior revisions. Zero, a printed dash, N/A, an unaligned value, and an absent value have different meanings. Monetary priority rows keep the source currency/scale. Read centered current/prior year headings and explicitly printed or single-period headers without using the report date as a forecast year.
- **Argus:** Tie a quoted price to the PDF and report date that supplied it. Unopened optional sources are no longer counted as failed checks. Preserve explicit estimate suffixes and differences in actual/forecast status between metrics within one period. Keep Analyst and A6 targets separate. Preserve comma-grouped prices and full printed Options risk ranks. Export source/table details for Options, too.
- **Reading:** A First forecast control appears on wide tables with both historical and forecast columns. Every year is still available. Opening the original PDF from a cited cell keeps the page. Adding a missing Argus source preserves the session entry; reimporting a different source set or identically named files no longer opens the wrong bundle. Already inspected files are reused during staged import.
- **Maintenance:** Git history starts from the verified 4.4 release. Automated checks use a generated PDF on mobile-width Chromium and refuse extra files in the website bundle. A separate local command compares licensed PDFs to independently checked values. No reports, account setup, or hosted database are required for GitHub checks.
