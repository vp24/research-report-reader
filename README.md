# Research Report Reader 4.17

A public, static Morningstar and Argus PDF reader for phones and computers.
It surfaces source financials, forecasts, targets and analyst reasoning, retaining
historical years, units, actual/forecast labels and distinctions between sources.
It does not generate an independent investment recommendation. On the opening screen, tap the visible **Choose Files** button or anywhere in its box (or drop PDFs on a computer). **File picker didn’t open?** offers a direct browser link and, where available, an alternative system chooser. **Which PDFs can I open?** explains the supported files and offers an optional way to stage Argus sources one at a time. One Morningstar or Argus PDF opens directly, including a single Analyst PDF saved from a mobile app. The reader only shows the reports you selected. If you start with one Argus PDF, tap **Add PDF** when you get another. For a matching company, choose **Add to this report** or **Open separately**. Use **Combine PDFs** beside the open source to attach another Argus type to the same company. The reader shows each file’s own type and date. A renamed copy reopens the original; a different edition of the same source stays separate.

**Argus on a phone:** Open the Analyst PDF directly. Start with the dated rating, target, reported price and valuation. The annual and quarterly charts place periods down the screen when they contain one or two measures. Tap **History** and choose a year for that year's financial tables, or use **More** for commentary, source PDFs and other available sections. A6 and Options appear in their own sections only if added.

**Morningstar on a phone** — Open the Equity Analyst Report PDF directly. Tap **View financials & forecasts** to see the priority fields and both sides of a forecast revision. Swipe to see earlier and later years. Tap the date beside the stars to check the cover rating when a timestamp is available. Under **Analyst research**, a split Bulls Say or Bears Say list links to both pages.

All years open by default. Tap a metric for all its periods, or a year or quarter heading for one period. Tap a figure for its source PDF page, then use Back or Close to return. Switching reports in the same tab remembers your position and fiscal-year selection for each report. Fiscal-year filters never change the export. **Share reader link** shares the website only.

If a chart misses a number or two numbers collide in one table column, independently aligned quarters, years and forecast revisions stay visible. If the row cannot be aligned safely, open its original PDF page. “Not captured” means the reader found no value at that position; “Review” flags conflicting placement. A printed zero, dash or N/A keeps its original meaning. When you tap a value, the PDF viewer highlights the printed figure if its position is known.

[Build checks and website download](https://github.com/vp24/research-report-reader/actions/workflows/verify.yml) · [Report an extraction error](https://github.com/vp24/research-report-reader/issues/new?template=reading-discrepancy.yml)

## Publish

For a website ZIP from GitHub, follow [GITHUB-SETUP.md](GITHUB-SETUP.md). If you already have **WEBSITE-UPLOAD.zip**, go straight to [START-HERE.txt](START-HERE.txt) for Cloudflare Pages Direct Upload. Its root contains index.html, _headers, _redirects and all
runtime assets. No backend, credentials, database, or build step is required.
The `public/` directory in this repository contains the same deployable website.

## Session-only reports

PDF bytes, parsed report data and comparison snapshots are kept in JavaScript
memory only. Nothing is written to IndexedDB, localStorage, sessionStorage or
cookies. Reports are not sent to a server. Returning to a recently read report reuses its verified figures in this tab. A different tab starts empty.
Refresh, navigation or closing the tab ends the session. Clear session resets
reports and releases source-viewer data and temporary original-PDF URLs.
The browser can warn before leaving, but mobile browsers may discard a tab
without warning. Original downloaded files are never changed by the app.

A browser may cache the website's code; the service worker stores only a generic
offline screen. No reports are written to the browser cache. Cold-start offline use is not supported.
Already displayed tables remain readable when connectivity drops.

## Development only

Node 24+ is used for the local preview and automated tests. Website visitors and
publishers do not need Node or npm.

- npm ci
- npm start — preview at http://127.0.0.1:8080
- npm test — session, financial accuracy, comparison and packaging tests
- npx playwright install --with-deps chromium webkit, then npm run test:public and npm run test:mobile — generated PDFs, Android Chromium and iPhone WebKit profiles
- READER_HANDOFF=/path/to/private/handoff npm run test:corpus — compare PDF cells to independently checked source rows
- READER_CORPUS=/path/to/private/reports npm run test:reading
- READER_CORPUS=/path/to/private/reports npm run test:source
- READER_CORPUS=/path/to/private/reports npm run test:browser

Set CHROMIUM_EXECUTABLE_PATH to use a local Chromium binary; the phone suite defaults to both engines. READER_ENGINES=chromium or webkit runs one explicitly. Browser emulation does not verify an actual operating system’s file picker.
Regression PDF files are intentionally excluded from the website and release.

See HANDOFF.md for architecture, VALIDATION.md for test results and limitations, and GITHUB-SETUP.md for the maintenance workflow. To build the deployable site run `python3 package-release.py --site-only artifacts/WEBSITE-UPLOAD.zip`. The public website itself does not use Python or Node.
