// If any part of the app fails to download, try once more, then say so instead of loading forever.
addEventListener('error', e => {
  if (e.target?.tagName !== 'SCRIPT') return;
  if (!location.search.includes('retry')) return location.replace('?retry');
  document.getElementById('status').textContent = 'Part of the page did not load. Check your connection and reload.';
  document.getElementById('load').hidden = true;
}, true);
