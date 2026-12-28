// Установщик для Windows и APK лежат в папке download зашифрованными, её готовит Publish-Site.cmd. Пароль проверяется, и файл расшифровывается здесь, в браузере.
// Если такой папки нет, страница ищет открытый выпуск в репозитории, в котором лежит сайт: https://ИМЯ.github.io/РЕПОЗИТОРИЙ/
const owner = location.hostname.match(/^([^.]+)\.github\.io$/i);
const home = owner ? `${owner[1]}/${location.pathname.split('/')[1] || location.hostname}` : '';
const find = id => document.getElementById(id);

// Windows и Android закрыты одним паролем, но каждый файл своей солью.
const kinds = {
  windows: { folder: 'download', file: 'Relay-Setup.exe', type: 'application/octet-stream', format: 'Установщик' },
  android: { folder: 'download/android', file: 'Relay.apk', type: 'application/vnd.android.package-archive', format: 'Файл APK' },
};

function describe(name, version, date, size) {
  find(`${name}-status`).textContent = `Версия ${version} от ${new Date(date).toLocaleDateString('ru-RU')}`;
  find(`${name}-format`).textContent = `${kinds[name].format}, ${Math.round(size / 1048576)} МБ`;
  find(`${name}-format`).hidden = false;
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

function offerLocked(setups) {
  const say = text => { find('release-note').textContent = text; };
  for (const [name, setup] of Object.entries(setups)) {
    describe(name, setup.version, setup.date, setup.size);
    find(name).hidden = find(`${name}-open`).hidden = false;
  }
  find('android-help').hidden = !setups.android;
  // На телефоне нужный файл стоит первым, и Enter загружает его.
  if (setups.android && /android/i.test(navigator.userAgent)) find('windows').before(find('android'));
  find('release-secret').hidden = false;
  if (home) {
    find('release-libraries').href = `https://github.com/${home}/releases`;
    find('release-libraries').hidden = false;
  }
  find('release-form').onsubmit = async event => {
    event.preventDefault();
    const name = event.submitter?.value || Object.keys(setups)[0], setup = setups[name], kind = kinds[name], buttons = document.querySelectorAll('.package-row button');
    for (const button of buttons) button.disabled = true;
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
        const reply = await fetch(`${kind.folder}/${number}.bin?${encodeURIComponent(setup.salt)}`);
        if (!reply.ok) throw new Error(reply.status);
        parts.push(new Blob([await unlock(key, setup, number, await reply.arrayBuffer())]));
      }
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob(parts, { type: kind.type }));
      link.download = kind.file;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 60000);
      say(`Готово. Откройте ${kind.file} из папки загрузок.`);
    } catch {
      say('Не удалось загрузить файл. Обновите страницу и попробуйте ещё раз.');
    } finally {
      for (const button of buttons) button.disabled = false;
    }
  };
}

function offerOpen() {
  find('release-download').href = `https://github.com/${home}/releases/latest/download/Relay-Setup.exe`;
  find('release-download').hidden = false;
}

async function showRelease() {
  const setups = {};
  await Promise.all(Object.entries(kinds).map(async ([name, kind]) => {
    try {
      const locked = await fetch(`${kind.folder}/relay.json`, { cache: 'no-cache' });
      if (locked.ok) setups[name] = await locked.json();
    } catch {
      // Тогда остаётся открытый выпуск.
    }
  }));
  if (Object.keys(setups).length > 0) return offerLocked(setups);
  if (!home) return;
  try {
    const reply = await fetch(`https://api.github.com/repos/${home}/releases/latest`);
    if (!reply.ok) return; // Выпусков ещё нет, страница так и говорит.
    const release = await reply.json(), setup = release.assets.find(item => item.name === 'Relay-Setup.exe');
    if (!setup) return;
    describe('windows', release.tag_name.replace(/^v/, ''), release.published_at, setup.size);
    offerOpen();
  } catch {
    // GitHub не ответил, и страница оставляет прежний текст.
  }
}

showRelease();
