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
  function pending() {
    if (input.files && input.files.length) progress.textContent = 'Selected ' + (input.files.length === 1 ? input.files[0].name : input.files.length + ' PDFs') + ' · Starting the reader…';
  }
  function discard() { input.value = ''; progress.textContent = ''; }
  window.addEventListener('pagehide', discard);
  function cleanup() {
    window.removeEventListener('pagehide', discard);
    clearTimeout(slow);
    input.removeEventListener('input', pending);
    input.removeEventListener('change', pending);
  }
  function unavailable() {
    cleanup(); zone.hidden = true; input.disabled = true; progress.textContent = ''; input.value = '';
    recovery.hidden = false;
    el('startup-title').textContent = 'The reader didn’t finish loading';
    el('startup-message').textContent = 'Check your connection, then reopen the website in your browser and choose the PDF again.';
  }
  input.addEventListener('input', pending);
  input.addEventListener('change', pending);
  // FileList remains on the input until the real intake listener has taken it.
  zone.hidden = false; input.disabled = false; help.hidden = false; recovery.hidden = true;
  const slow = setTimeout(function () {
    recovery.hidden = false;
    el('startup-title').textContent = 'The reader is taking longer to load';
    el('startup-message').textContent = 'You can wait here, or reopen the website and choose your PDF again.';
  }, 10000);
  import('./boot.js').then(function () { cleanup(); recovery.hidden = true; }, unavailable);
}());
