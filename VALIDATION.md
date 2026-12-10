# Release checks — 4.17.0

December 10, 2026. Compared a 21-page Morningstar Equity Analyst Report saved from a phone with the 22-page desktop reference for the same issuer. Both contain selectable text on US Letter pages. The two editions have different dates and PDF producer versions. The five annual tables moved from page 13 to 12 and the leverage, revisions and valuation inputs from page 14 to 13. Both cover three actual and five forecast years. Differences in published prices and revisions cannot be attributed to the device.

On 4.15 the mobile file already matched 409 independently checked cells across nine tables. The 392 annual, summary and revision cells plus 17 valuation inputs retained their values, missing markers, period types, model dates and printed locations on 4.17. Poppler positions confirmed each value, including two cash flow cells with an overlapping invisible text token. The full financial models of both editions matched 4.15 after excluding the parser version. A separate private manifest for the newer edition avoids mixing two sets of expected values for one ticker. All 124 figures in its eight period views matched the reference rows. These counts overlap.

Both editions lost a continuation and a final bullet after a competitor grid. The old reader also exposed font codes in dated peer ratings and dropped the cash flow table's shared currency and scale on unlabeled rows. Tested an invented PDF with a misplaced bullet in text order, a sidebar, an intervening peer table, shifted financial pages, distinct rating and model dates, a non-USD scale, and missing or ambiguous boundaries. The text fallback remains available on unrecognized layouts.

In local Chromium and WebKit phone profiles, both reports opened in one tab. Checked the cover and peer timestamps, all six analyst points, both continuation links, current and prior evidence, units, text downloads, session reset and page width at 320, 390, 412, 1024 and 1440 CSS pixels. No external report requests or page errors were observed. These tests exercise two desktop browser engines with mobile viewports. Physical device pickers, a live deployment and other unseen formats remain unverified.

The original private suite still matched 1,375 figures from 132 tables in 24 reports. Checks covered 952 printed locations and 668 independently matched cells in 426 period views containing 3,052 displayed cells. Only synthetic fixtures belong in this repository.

# Release checks — 4.16.0

December 9, 2026. Reopened a single Analyst PDF saved from a phone and a separate three-file desktop set. In local Chromium, the Analyst annual and quarterly charts kept four years and 16 quarters at narrow widths. Both the issuer and dated figures led the reading order. The three-report test kept the Analyst and A6 targets, prices, dates and historical tables separate. A year opened six historical groups in the Analyst PDF. Synthetic tests cover the filtered quarter rows, missing chart sections, optional source navigation and separate histories for identical years across two originals.

The private regression set matched all 1,375 checked figures in 132 tables across 24 PDFs. Independent checks covered 952 printed positions and 668 reference figures among 3,052 cells in 426 period views. The checks overlap; they are not a general accuracy score or a physical-device test.

# Release checks — 4.15.0

Updated December 9, 2026. A separate mobile-exported Analyst PDF was selected through the native file input in local Chromium. The single report opened without a wizard. Checked source price, target, four annual periods, 16 quarters, five separate notes, two marked rating horizons and separate guidance and analyst revisions with different prior values. The source links opened the relevant pages. There was no external request, script error or page-level overflow at 320, 390, 412, 1024 and 1440 CSS pixels, and refresh cleared the report. This is browser testing, not a physical phone or a production-host check.

Generated examples cover rating cells in different positions, ambiguous or missing highlights, signs at the beginning of a bullet, mixed guidance and consensus and appending optional sources. The private reference run matched all 1,375 checked figures in 132 tables across 24 reports. The period view matched 668 independent references among 3,052 displayed cells across 426 selections; 952 printed positions were checked separately. These counts overlap and are not an accuracy score. Only synthetic cases and code belong in the repository.

## Intake and source fidelity (4.14)

Reproduced two failures in the preceding code: dropping a PDF before boot completed left the library empty, and a collision in one printed table column cleared independently aligned years. Browser tests now cover a cold drop, choosing and dropping in either order, leaving before boot, cancelling both Morningstar shortcuts, and recovering an additional file on return from the OS picker. The generated-PDF test opens a period on a phone, reads the confirmed figures, and follows the disputed revision to the correct source page. No report or filename is sent to a server.

Invented Morningstar and Argus PDFs test a negative actual, a genuine zero, a printed N/A, two values under one heading, and a stray value outside the grid. Tests compare per-cell evidence, both revision dates, the overview, the text export, and comparisons. Separate tests cover accounting terms and explicit signs in analyst quotes. The 24-report reference run matched 1,375 independently transcribed cells from 132 tables. Across all 426 tested period selections, 3,052 displayed values retained their figure or status; 668 were matched to the independent transcriptions. Independent position checks located 952 figures on the original pages. These checks overlap and do not establish an accuracy percentage for unfamiliar layouts.

## File selection (4.13)

The browser tests tap the painted native file input and two other parts of its label, wait for a system chooser event, cancel twice, and then open an actual PDF. The staged Argus test cancels and reopens the input inside the modal. Other cases cover a slow cloud file, the same file after a read error, focus returning without a change event, missing optional modules, failed startup and opening the package directly from disk. The alternate picker is tested with simulated OS responses; these tests do not operate a physical phone or its third-party file manager.

Rechecked the 24 local reports: 426 periods, 3,052 linked values and 668 independent transcriptions. No provider PDF or original filename enters the distribution. The live 4.12 chooser also opened an invented Morningstar report in Chrome; this does not establish what blocked a particular phone.

## Opening screen (4.12)

The start screen and the file picker fit 320×568, 390×844, 768×1024, 1366×768 and 844×390 viewports. The browser checks pause the bootstrap and reader modules separately so a file can be selected before either is available. The chosen file opens once and its first financial figure retains its original PDF page. Other cases cover early file rejection, native keyboard selection, text vs. file drag, Argus guide cancellation and keyboard focus after opening or clearing a report. CI runs these cases on Android Chromium and iPhone WebKit profiles, with a separate desktop keyboard/drop case on Chromium.

The 24 reference reports were reopened through the new picker. The 426 period selections still yielded the same 3,052 source-linked values; 668 distinct values also matched the independent transcriptions. The existing private Chromium and simulated-DOM reading flows passed (21 and 17 scenarios).

## Financial and reading regressions

| Check | Result | What it establishes |
|---|---:|---|
| Unit and packaging tests | 68 passed | Source units, actual/forecast boundaries, current/prior, missing and ambiguous values, session identity, grouping, vendor file hashes and release contents. Generated PDFs challenge split tables, conflicting units/editions, repeated or reordered headings, missing fields, and summary versus series values. |
| Generated PDFs, real Chromium | 13 passed | A 320px viewport can reach every period, open its original evidence, download matching text, add three same-named Argus files without confusing them, choose one fiscal year and restore all years, inspect a split revision, identify a scan versus an unsupported file, and clear on refresh. No licensed PDFs needed. |
| Original handoff regressions | 88 passed | The original suite was run against the current parser and bundled engine using the 24 reference PDFs: Morningstar plus Argus Analyst, A6 and Options for six issuers. |
| Independent source checks | 10 passed | Six Argus categorical comparisons with independent Poppler text, non-USD layout, and cross-page revisions, a real chart with one label removed or an unfamiliar color, and independent printed-location checks. |
| Real-report reading flows | 17 passed | All priority fields together, all eight years in the PayPal example, individual source cells, correct original PDF page, separate per-figure dates, annual/quarterly year focus, staged Argus updates and session switching. |
| Real-report Chromium flows | 21 passed | 320/390/1440px layouts, import and completion, report switching, offline screen, no report uploads, cookies or storage entries. |

Across the six suites above, 212 checks passed. The additional phone suite exercises 22 scenarios per engine (Android Chromium and iPhone WebKit profiles). It checks the opening estimate and reachability of both ends of a table, the exact tapped metric and edition, matching PDF pages, the separate Analyst/A6 prices, finding a quoted number, returning to a filtered report, and that a new one includes all its years. It also checks Back, narrow/landscape layouts, link-only sharing and session cleanup. GitHub Actions runs both engines; the private corpus is tested locally.

The period-reading check opened all 24 reference PDFs. Eighteen had fiscal tables. Across 426 period selections in the rendered UI, all 3,052 displayed cells matched their underlying table cells and source pages; 668 distinct cells in that view also matched independently transcribed printed values. The six Options reports did not acquire synthetic fiscal periods. An independent match requires the source type, table, page, printed metric and period to agree. These counts overlap the parser regressions below.

On a 390px phone, the JPMorgan quarterly table still used 632px of width after filtering to a fiscal year. A quarter heading now opens those figures without horizontal scrolling. The PayPal FY 2026 sheet shows 18 figures from five priority sections, including both versions of the revenue and net-income revisions. The phone scenarios check source-page navigation, focus return, all-years availability, zero, missing and ambiguous values, duplicate labels, financial units and dates on generated PDFs.

In a 390px-wide Chromium comparison, opening the JPMorgan Analyst and A6 PDFs separately used to create two entries. The new picker offered attachment and kept one entry with two originals. Returning to the 22-page PayPal report previously reread all 22 pages before display; it now rereads zero. All 24 source snapshots matched before and after a cached return. Other tests exercised an overlapping selection, a renamed PDF, choosing between multiple editions, Back/cancel, reset, a conflicting exchange and explicit grouping with per-source exchange labels.

Previously, on the same 390 × 844 Chromium viewport at the top of each report, the first Argus annual data row in the JPMorgan example moved from 2,612 to 1,109 CSS pixels from the top. The first Morningstar financials row in the PayPal example moved from 1,442 to 1,202. These are layout measurements on two PDFs, not timing or extraction accuracy estimates.

An independent Poppler position check located **952 printed figures in 12 original PDFs**, covering Morningstar priority metrics, current/prior revisions, and Argus Analyst annual/quarterly chart values. At 320px wide and 200% zoom, a browser test verifies that the selected figure actually scrolls into view. A separate local comparison matched **1,375 cells across 241 independently checked rows in 132 tables from 24 PDFs**. Their row labels, printed period columns and PDF page numbers matched the private reference data. This check overlaps some handoff regressions; it is not a percentage accuracy score. No report PDFs, customer information or private goldens are in the release or in Git history.

## Repeat it

- After installing development dependencies, run `npm test` and `npm run test:public`. The latter requires Playwright Chromium (`npx playwright install chromium` or `CHROMIUM_EXECUTABLE_PATH` pointing at a Chromium executable). GitHub runs these on pushes and pull requests to main once the repository is published and Actions enabled. It also builds the website ZIP.
- For private source validation, set `READER_HANDOFF` to the directory with `corpus-manifest.json`, `table-goldens.json` and its reports directory. Run `npm run test:corpus`. With Chromium installed, `npm run test:period:corpus` verifies the rendered period sheet against the same private inputs. Add an unfamiliar issuer by adding files to the private manifest and independently reading its expected table headers, page numbers and row values. No code changes are needed to add a regression case.
- Set `READER_CORPUS` to the private **PDF directory** for `npm run test:source`, `npm run test:reading` and `npm run test:browser`. These focused tests exercise the existing handoff cases. The source accuracy check also needs Poppler's pdftotext. Real PDF inputs are not necessary to build or publish the site.

## Practical limits

Unseen layouts are not guaranteed. A page containing only printed headers may still require visual inspection: the missing-text notice detects pages with no selectable text at all. Continuations are combined only when the repeated sections give compatible model context; conflicting source figures remain separate. Scans without selectable text need the original text-based PDF; there is no OCR. A printed dash, N/A, or “None” is not a numerical zero. Review an ambiguous value against the original; the reader does not validate the analyst's forecast or fetch live prices. Each visitor’s tab processes its own PDFs and clears them on refresh/close. A phone may discard a background tab.

Run npm run test:mobile with Chromium and WebKit installed to exercise both the Pixel and iPhone touch profiles. Browser emulation tests the reader and the file-input API; it does not operate the real OS Files/Downloads or share sheet. A quick check on an actual iPhone and Android with a downloaded PDF is still useful before forwarding the link. See the repository’s Actions page for the status of each public build. The licensed regression PDFs are tested locally and are never uploaded to GitHub.
