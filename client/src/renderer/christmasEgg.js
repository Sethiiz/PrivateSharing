window.TDG = window.TDG || {};

// Easter egg do tema de Natal: sempre que o número 4 aparecer no horário do
// sistema (hora ou minuto), um personagem espia pelo canto da tela. Clicar
// nele desbloqueia o tema secreto de Natal. Depois de desbloqueado, some de
// vez — já cumpriu o papel de segredo.
TDG.christmasEgg = (() => {
  const { settings } = TDG;
  const el = document.getElementById('xmasPeek');

  function timeHasFour() {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    return `${hh}${mm}`.includes('4');
  }

  function refresh() {
    el.hidden = settings.getChristmasUnlocked() || !timeHasFour();
  }

  el.addEventListener('click', () => {
    TDG.configPanel.unlockChristmasTheme();
    refresh();
  });

  refresh();
  setInterval(refresh, 15000);
})();
