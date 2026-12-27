// Установщик лежит в папке download зашифрованным, её готовит Publish-Site.cmd. Пароль проверяется и файл расшифровывается здесь, в браузере.
// Если такой папки нет, страница ищет открытый выпуск в репозитории, в котором лежит сайт: https://ИМЯ.github.io/РЕПОЗИТОРИЙ/
const owner = location.hostname.match(/^([^.]+)\.github\.io$/i);
const home = owner ? `${owner[1]}/${location.pathname.split('/')[1] || location.hostname}` : '';
const find = id => document.getElementById(id);

function describe(version, date, size) {
  find('release-status').textContent = `Версия ${version} от ${new Date(date).toLocaleDateString('ru-RU')}`;
  find('release-format').textContent = `Установщик, ${Math.round(size / 1048576)} МБ`;
  find('release-format').hidden = false;
}

const bytes = text => Uint8Array.from(atob(text), letter => letter.charCodeAt(0));

async function keyFrom(password, setup) {
  const plain = await crypto.subtle.importKey('raw', new TextEncoder().encode(password.trim().normalize()), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: bytes(setup.salt), iterations: setup.rounds }, plain, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
}

function unlock(key, setup, number, data) {
  const iv = new Uint8Array(12);
  new DataView(iv.buffer).setInt32(8, number);
  return crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(`${number}/${setup.parts}`) }, key, data);
}

function offerLocked(setup) {
  const say = text => { find('release-note').textContent = text; }, button = find('release-open');
  describe(setup.version, setup.date, setup.size);
  find('release-form').hidden = false;
  if (home) {
    find('release-libraries').href = `https://github.com/${home}/releases`;
    find('release-libraries').hidden = false;
  }
  find('release-form').onsubmit = async event => {
    event.preventDefault();
    button.disabled = true;
    try {
      say('Проверяю пароль…');
      const key = await keyFrom(find('release-password').value, setup);
      try {
        await unlock(key, setup, 0, bytes(setup.check));
      } catch {
        say('Пароль не подошёл.');
        find('release-password').select();
        return;
      }
      const parts = [];
      for (let number = 1; number <= setup.parts; number++) {
        say(`Загружаю: ${Math.round((number - 1) * 100 / setup.parts)} %`);
        // Соль новая у каждого выпуска, поэтому браузер не подсунет часть прошлого.
        const reply = await fetch(`download/${number}.bin?${encodeURIComponent(setup.salt)}`);
        if (!reply.ok) throw new Error(reply.status);
        parts.push(new Blob([await unlock(key, setup, number, await reply.arrayBuffer())]));
      }
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob(parts, { type: 'application/octet-stream' }));
      link.download = 'Relay-Setup.exe';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 60000);
      say('Готово. Откройте Relay-Setup.exe из папки загрузок.');
    } catch {
      say('Не удалось загрузить файл. Обновите страницу и попробуйте ещё раз.');
    } finally {
      button.disabled = false;
    }
  };
}

function offerOpen() {
  find('release-download').href = `https://github.com/${home}/releases/latest/download/Relay-Setup.exe`;
  find('release-download').hidden = false;
}

async function showRelease() {
  try {
    const locked = await fetch('download/relay.json', { cache: 'no-cache' });
    if (locked.ok) {
      offerLocked(await locked.json());
      return;
    }
  } catch {
    // Тогда остаётся открытый выпуск.
  }
  if (!home) return;
  try {
    const reply = await fetch(`https://api.github.com/repos/${home}/releases/latest`);
    if (!reply.ok) return; // Выпусков ещё нет, страница так и говорит.
    const release = await reply.json(), setup = release.assets.find(item => item.name === 'Relay-Setup.exe');
    if (!setup) return;
    describe(release.tag_name.replace(/^v/, ''), release.published_at, setup.size);
    offerOpen();
  } catch {
    // GitHub не ответил, и страница оставляет прежний текст.
  }
}

showRelease();
