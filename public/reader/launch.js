// Classic and relative so a locally opened deployment ZIP can explain where to go.
// The HTML already offers recovery if even this tiny script cannot be fetched.
(function () {
  const el = id => document.getElementById(id);
  const zone = el('drop-zone'), input = el('start-files'), help = el('picker-help');
  const recovery = el('start-unavailable'), progress = el('start-progress');
  if (location.protocol === 'file:') {
    el('startup-title').textContent = 'Open the reader website to choose a PDF';
    el('startup-message').textContent = 'This downloaded folder is the website deployment package. Your PDFs can be opened from the reader link below.';
    return;
  }
  const root = new URL('/', location.href).href;
  el('picker-link').href = root;
  el('startup-link').href = root;
  let staged = [];
  function remember(files) {
    if (!files || !files.length) return;
    staged = Array.from(files); // A dropped FileList is only readable during the event.
    progress.textContent = 'Selected ' + (staged.length === 1 ? staged[0].name : staged.length + ' PDFs') + ' · Starting the reader…';
  }
  function pending() { remember(input.files); }
  function isFileDrag(e) { return Array.from(e.dataTransfer?.types || []).includes('Files'); }
  function drag(e) { if (isFileDrag(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } }
  function drop(e) {
    if (!isFileDrag(e)) return;
    e.preventDefault();
    if (e.dataTransfer.files.length) { input.value = ''; remember(e.dataTransfer.files); }
  }
  function discard() { staged = []; input.value = ''; progress.textContent = ''; }
  window.addEventListener('pagehide', discard);
  function cleanup() {
    window.removeEventListener('pagehide', discard);
    clearTimeout(slow);
    input.removeEventListener('input', pending);
    input.removeEventListener('change', pending);
    document.removeEventListener('dragover', drag);
    document.removeEventListener('drop', drop);
  }
  function unavailable() {
    cleanup(); discard(); zone.hidden = true; input.disabled = true;
    recovery.hidden = false;
    el('startup-title').textContent = 'The reader didn’t finish loading';
    el('startup-message').textContent = 'Check your connection, then reopen the website in your browser and choose the PDF again.';
  }
  input.addEventListener('input', pending);
  input.addEventListener('change', pending);
  document.addEventListener('dragover', drag);
  document.addEventListener('drop', drop);
  zone.hidden = false; input.disabled = false; help.hidden = false; recovery.hidden = true;
  const slow = setTimeout(function () {
    recovery.hidden = false;
    el('startup-title').textContent = 'The reader is taking longer to load';
    el('startup-message').textContent = 'You can wait here, or reopen the website and choose your PDF again.';
  }, 10000);
  import('./boot.js').then(function (reader) {
    pending(); // A device picker can populate files without firing change.
    const files = staged;
    cleanup(); discard(); recovery.hidden = true;
    reader.startIntake(files);
  }).catch(unavailable);
}());
