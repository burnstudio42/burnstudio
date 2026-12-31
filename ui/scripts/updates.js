(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const t = (ru, en) => document.documentElement.lang === 'ru' ? ru : en;
  const {version, badge} = window.BurnStudioRelease;
  const dialog = $('updateDialog');
  const preview = $('updatePreview');
  const button = $('updateCheck');
  const channelKey = 'burnstudio.updates.preview';
  const skipKey = 'burnstudio.updates.skip';
  const invoke = (cmd, args) => window.__TAURI__.core.invoke(cmd, args);
  let busy = false;
  let latest;
  let status = '';

  function parse(tag) {
    const match = /^v?(\d{1,9})\.(\d{1,9})\.(\d{1,9})(?:\.(\d{1,9}))?(?:-(alpha|beta|rc)(?:\.?(\d{1,9}))?)?$/i.exec(tag);
    if (!match) return null;
    const [, major, minor, patch, revision, stage, number] = match;
    const rank = {alpha: 0, beta: 1, rc: 2};
    return [major, minor, patch, revision || 0, rank[stage?.toLowerCase()] ?? 3, number || 0].map(Number);
  }

  function newer(a, b) {
    for (let i = 0; i < a.length; i++) {
      if (a[i] !== b[i]) return a[i] > b[i];
    }
    return false;
  }

  function findUpdate(releases) {
    let best = parse(version);
    let tag = null;
    for (const release of releases) {
      const parts = parse(release.tag_name);
      if (!parts || release.draft) continue;
      if (!preview.checked && (release.prerelease || parts[4] < 3)) continue;
      if (newer(parts, best)) {
        best = parts;
        tag = release.tag_name;
      }
    }
    return tag;
  }

  function localize() {
    $('settingsAboutText').textContent = ('BurnStudio v' + version + ' ' + badge).trim();
    $('updatePreviewLabel').textContent = t('Предлагать тестовые версии', 'Include pre-releases');
    button.textContent = busy ? t('Проверяем…', 'Checking…') : t('Проверить обновления', 'Check for updates');
    button.disabled = preview.disabled = busy;
    $('updateStatus').textContent = {
      current: t('Новых версий нет.', 'No updates available.'),
      failed: t('Не удалось проверить обновления. Попробуйте позже.', 'Update check failed. Try again later.')
    }[status] || '';
    $('updateStatus').hidden = !status;
    $('updateTitle').textContent = t('Доступно обновление', 'Update available');
    $('updateLater').textContent = t('Позже', 'Later');
    $('updateSkip').textContent = t('Пропустить версию', 'Skip version');
    $('updateOpen').textContent = t('Открыть на GitHub', 'View on GitHub');
  }

  async function check(manual) {
    if (busy) return;
    busy = true;
    status = '';
    localize();
    try {
      latest = findUpdate(await invoke('check_releases'));
      if (!latest) {
        if (manual) status = 'current';
        return;
      }
      if (!manual && (localStorage.getItem(skipKey) === latest || document.querySelector('dialog[open]'))) return;
      $('updateVersion').textContent = 'BurnStudio v' + version + ' → v' + latest.replace(/^v/i, '');
      $('updateError').hidden = true;
      dialog.showModal();
    } catch {
      if (manual) status = 'failed';
    } finally {
      busy = false;
      localize();
    }
  }

  function start() {
    preview.checked = localStorage.getItem(channelKey) === '1';
    preview.onchange = () => {
      localStorage.setItem(channelKey, preview.checked ? '1' : '0');
      status = '';
      localize();
    };
    button.onclick = () => check(true);
    $('updateLater').onclick = () => dialog.close();
    $('updateSkip').onclick = () => {
      localStorage.setItem(skipKey, latest);
      dialog.close();
    };
    $('updateOpen').onclick = async () => {
      try {
        await invoke('open_release', {tag: latest});
        dialog.close();
      } catch {
        $('updateError').textContent = t('Не удалось открыть браузер.', 'Could not open the browser.');
        $('updateError').hidden = false;
      }
    };
    localize();
    if (!window.__TAURI_INTERNALS__) return;
    if ($('firstLanguage').open) $('firstLanguage').addEventListener('close', () => check(false), {once:true});
    else check(false);
  }
  window.BurnStudioUpdates = { start, localize };
})();
