window.TDG = window.TDG || {};

// Banner de atualização automática + botão manual de "Verificar atualizações",
// os dois em Configurações.
TDG.updaterUi = (() => {
  const updateBanner = document.getElementById('updateBanner');
  const updateBannerBtn = document.getElementById('updateBannerBtn');
  const checkUpdateBtn = document.getElementById('checkUpdateBtn');
  const checkUpdateResult = document.getElementById('checkUpdateResult');

  updateBannerBtn.onclick = () => window.appUpdater.install();
  window.appUpdater.onDownloaded(() => {
    updateBanner.classList.add('show');
  });

  checkUpdateBtn.onclick = async () => {
    checkUpdateResult.textContent = 'Verificando…';
    const result = await window.appUpdater.checkNow();
    if (result.status === 'up-to-date') checkUpdateResult.textContent = 'Já está na versão mais recente.';
    else if (result.status === 'available') checkUpdateResult.textContent = `Encontrou a versão ${result.version} — baixando em segundo plano.`;
    else checkUpdateResult.textContent = `Erro ao verificar: ${result.message}`;
  };
})();
