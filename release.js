// Берёт последний выпуск из репозитория, в котором лежит сайт: https://ИМЯ.github.io/РЕПОЗИТОРИЙ/
// Файлы выпуска называются Relay-Setup.exe и Relay-source.zip. Менять эту страницу для новой версии не нужно.
const owner = location.hostname.match(/^([^.]+)\.github\.io$/i);
const home = owner ? `${owner[1]}/${location.pathname.split('/')[1] || location.hostname}` : '';

function show(id, file) {
  const link = document.getElementById(id);
  link.href = `https://github.com/${home}/releases/latest/download/${file}`;
  link.hidden = false;
}

async function showRelease() {
  const status = document.getElementById('release-status');
  try {
    const reply = await fetch(`https://api.github.com/repos/${home}/releases/latest`);
    if (reply.status === 404) return; // Выпусков ещё нет, страница так и говорит.
    if (!reply.ok) throw new Error(reply.status);
    const release = await reply.json();
    const find = name => release.assets.find(item => item.name === name);
    const setup = find('Relay-Setup.exe');
    if (!setup) return;
    show('release-download', setup.name);
    if (find('Relay-source.zip')) show('release-source', 'Relay-source.zip');
    status.textContent = `Версия ${release.tag_name.replace(/^v/, '')} от ${new Date(release.published_at).toLocaleDateString('ru-RU')}`;
    const format = document.getElementById('release-format');
    format.textContent = `Установщик, ${Math.round(setup.size / 1048576)} МБ`;
    format.hidden = false;
  } catch {
    // GitHub не ответил про номер версии, но сами ссылки работают.
    show('release-download', 'Relay-Setup.exe');
    show('release-source', 'Relay-source.zip');
    status.textContent = 'Последняя версия';
  }
}

if (home) showRelease();
