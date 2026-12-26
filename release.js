// Set both HTTPS links when an approved Windows build and its source are public.
const release = {
  version: '',
  download: '',
  source: '',
  format: '',
};

function httpsAddress(value) {
  try {
    const address = new URL(value);
    return address.protocol === 'https:' && !address.username && !address.password ? address.href : null;
  } catch {
    return null;
  }
}

const download = httpsAddress(release.download);
const source = httpsAddress(release.source);

if (download && source && release.version) {
  document.getElementById('release-status').textContent = `Версия ${release.version}`;
  const downloadLink = document.getElementById('release-download');
  downloadLink.href = download;
  downloadLink.hidden = false;
  const format = document.getElementById('release-format');
  format.textContent = release.format;
  format.hidden = !release.format;
  const sourceLink = document.getElementById('release-source');
  sourceLink.href = source;
  sourceLink.hidden = false;
}
