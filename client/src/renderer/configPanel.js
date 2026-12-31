window.TDG = window.TDG || {};

TDG.configPanel = (() => {
  const { signaling, settings, theme } = TDG;

  const configDialog = document.getElementById('configDialog');
  const signalUrlInput = document.getElementById('signalUrlInput');
  const testSignalBtn = document.getElementById('testSignalBtn');
  const testSignalResult = document.getElementById('testSignalResult');
  const signalUrlLabel = document.getElementById('signalUrlLabel');
  const iceStunOnly = document.getElementById('iceStunOnly');
  const iceStunTurn = document.getElementById('iceStunTurn');
  const turnFields = document.getElementById('turnFields');
  const turnHostInput = document.getElementById('turnHostInput');
  const turnUserInput = document.getElementById('turnUserInput');
  const turnPassInput = document.getElementById('turnPassInput');
  const shareQualitySeg = document.getElementById('shareQualitySeg');
  const themeSwatches = document.getElementById('themeSwatches');
  const themeSwatchesColorblind = document.getElementById('themeSwatchesColorblind');
  const themeSwatchesHalloween = document.getElementById('themeSwatchesHalloween');
  const halloweenThemeSection = document.getElementById('halloweenThemeSection');
  const themeSwatchesChristmas = document.getElementById('themeSwatchesChristmas');
  const christmasThemeSection = document.getElementById('christmasThemeSection');
  const toastEl = document.getElementById('toast');
  const xmasUnlockModal = document.getElementById('xmasUnlockModal');
  const closeXmasUnlockBtn = document.getElementById('closeXmasUnlockBtn');
  const saveConfigBtn = document.getElementById('saveConfigBtn');
  const cancelConfigBtn = document.getElementById('cancelConfigBtn');
  const openConfigBtn = document.getElementById('openConfigBtn');

  function syncAppIcon(themeId) {
    if (window.appIcon) window.appIcon.set(themeId === 'halloween' ? 'halloween' : themeId === 'christmas' ? 'christmas' : 'default');
  }

  const COLORBLIND_THEME_IDS = ['green', 'red'];
  const HALLOWEEN_THEME_ID = 'halloween';
  const CHRISTMAS_THEME_ID = 'christmas';

  for (const [id, preset] of Object.entries(theme.PRESETS)) {
    let container = themeSwatches;
    if (id === HALLOWEEN_THEME_ID) container = themeSwatchesHalloween;
    else if (id === CHRISTMAS_THEME_ID) container = themeSwatchesChristmas;
    else if (COLORBLIND_THEME_IDS.includes(id)) container = themeSwatchesColorblind;

    const btn = document.createElement('button');
    btn.className = 'themeSwatch';
    btn.type = 'button';
    btn.title = preset.label;
    btn.dataset.themeId = id;
    btn.style.background = preset.accent;
    btn.onclick = () => {
      theme.apply(id);
      settings.setTheme(id);
      syncAppIcon(id);
      highlightActiveTheme();
      if (TDG.peersPanel) TDG.peersPanel.rerender();
    };
    container.appendChild(btn);
  }

  function highlightActiveTheme() {
    const current = settings.getTheme();
    document.querySelectorAll('.themeSwatch').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.themeId === current);
    });
  }

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(showToast.timer);
    showToast.timer = setTimeout(() => toastEl.classList.remove('show'), 4000);
  }

  function refreshHalloweenSectionVisibility() {
    halloweenThemeSection.hidden = !settings.getHalloweenUnlocked();
  }
  refreshHalloweenSectionVisibility();

  document.querySelector('.spookyO').onclick = () => {
    if (settings.getHalloweenUnlocked()) return;
    settings.setHalloweenUnlocked(true);
    refreshHalloweenSectionVisibility();
    showToast('Você desbloqueou o tema de Halloween! 🎃');
  };

  function refreshChristmasSectionVisibility() {
    christmasThemeSection.hidden = !settings.getChristmasUnlocked();
  }
  refreshChristmasSectionVisibility();

  function unlockChristmasTheme() {
    if (!settings.getChristmasUnlocked()) {
      settings.setChristmasUnlocked(true);
      refreshChristmasSectionVisibility();
    }
    xmasUnlockModal.hidden = false;
  }
  closeXmasUnlockBtn.onclick = () => (xmasUnlockModal.hidden = true);

  function openPanel() {
    signalUrlInput.value = settings.getSignalUrl();
    const turn = settings.getTurn();
    iceStunOnly.checked = !turn.enabled;
    iceStunTurn.checked = turn.enabled;
    turnFields.hidden = !turn.enabled;
    turnHostInput.value = turn.host;
    turnUserInput.value = turn.user;
    turnPassInput.value = turn.pass;
    testSignalResult.textContent = '';
    const shareQuality = settings.getShareQuality();
    for (const input of shareQualitySeg.querySelectorAll('input')) input.checked = input.value === shareQuality;
    highlightActiveTheme();
    configDialog.hidden = false;
  }

  function closePanel() {
    configDialog.hidden = true;
  }

  openConfigBtn.onclick = openPanel;
  document.getElementById('lobbyConfigBtn').onclick = openPanel;
  document.getElementById('errorConfigBtn').onclick = openPanel;
  iceStunOnly.onchange = () => (turnFields.hidden = true);
  iceStunTurn.onchange = () => (turnFields.hidden = false);

  cancelConfigBtn.onclick = closePanel;

  saveConfigBtn.onclick = () => {
    const newUrl = signalUrlInput.value.trim() || settings.DEFAULT_SIGNAL_URL;
    const urlChanged = newUrl !== settings.getSignalUrl();
    settings.setSignalUrl(newUrl);

    settings.setTurn({
      enabled: iceStunTurn.checked,
      host: turnHostInput.value.trim(),
      user: turnUserInput.value.trim(),
      pass: turnPassInput.value,
    });

    const qualityInput = shareQualitySeg.querySelector('input:checked');
    if (qualityInput) settings.setShareQuality(qualityInput.value);

    signalUrlLabel.textContent = newUrl;
    if (urlChanged) signaling.connect();

    closePanel();
  };

  testSignalBtn.onclick = () => {
    testSignalResult.textContent = 'Testando…';
    const url = signalUrlInput.value.trim();
    let settled = false;
    let testWs;
    try {
      testWs = new WebSocket(url);
    } catch {
      testSignalResult.textContent = 'URL inválida.';
      return;
    }
    const timeout = setTimeout(() => {
      if (settled) return;
      settled = true;
      testSignalResult.textContent = 'Não respondeu a tempo.';
      testWs.close();
    }, 4000);
    testWs.onmessage = (event) => {
      if (settled) return;
      const msg = JSON.parse(event.data);
      if (msg.type === 'welcome') {
        settled = true;
        clearTimeout(timeout);
        testSignalResult.textContent = 'Conectado com sucesso.';
        testWs.close();
      }
    };
    testWs.onerror = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      testSignalResult.textContent = 'Erro ao conectar.';
    };
  };

  return { openPanel, closePanel, unlockChristmasTheme };
})();
