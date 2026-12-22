window.TDG = window.TDG || {};

TDG.patchNotesUi = (() => {
  const patchNotesDialog = document.getElementById('patchNotesDialog');
  const patchNotesTitle = document.getElementById('patchNotesTitle');
  const patchNotesList = document.getElementById('patchNotesList');
  const closePatchNotesBtn = document.getElementById('closePatchNotesBtn');
  const openPatchNotesBtn = document.getElementById('openPatchNotesBtn');

  closePatchNotesBtn.onclick = () => (patchNotesDialog.hidden = true);

  function compareVersions(a, b) {
    const pa = a.split('.').map(Number);
    const pb = b.split('.').map(Number);
    for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
      const diff = (pa[i] || 0) - (pb[i] || 0);
      if (diff !== 0) return diff;
    }
    return 0;
  }

  function getSortedVersions() {
    return Object.keys(TDG.patchNotes).sort(compareVersions);
  }

  // versions: lista de versões a mostrar, da mais antiga pra mais nova.
  function renderPatchNotes(versions, title) {
    patchNotesTitle.textContent = title;
    patchNotesList.innerHTML = '';
    const newestFirst = [...versions].reverse();
    const showGroupTitles = newestFirst.length > 1;
    for (const v of newestFirst) {
      const notes = TDG.patchNotes[v];
      if (!notes) continue;
      const group = document.createElement('div');
      group.className = 'patchNotesGroup';
      if (showGroupTitles) {
        const header = document.createElement('div');
        header.className = 'patchNotesGroupTitle';
        header.textContent = `Versão ${v}`;
        group.appendChild(header);
      }
      const ul = document.createElement('ul');
      for (const line of notes) {
        const li = document.createElement('li');
        li.textContent = line;
        ul.appendChild(li);
      }
      group.appendChild(ul);
      patchNotesList.appendChild(group);
    }
    patchNotesDialog.hidden = false;
  }

  const showAllPatchNotes = () => renderPatchNotes(getSortedVersions(), 'Histórico de novidades');
  openPatchNotesBtn.onclick = showAllPatchNotes;
  document.getElementById('lobbyPatchNotesBtn').onclick = showAllPatchNotes;

  async function checkPatchNotes() {
    const version = await window.appInfo.getVersion();
    document.getElementById('appVersionText').textContent = `Versão ${version}`;
    const lastSeen = localStorage.getItem('lastSeenVersion');
    if (lastSeen && lastSeen !== version) {
      const unseen = getSortedVersions().filter(
        (v) => compareVersions(v, lastSeen) > 0 && compareVersions(v, version) <= 0 && TDG.patchNotes[v]
      );
      if (unseen.length > 0) {
        renderPatchNotes(unseen, unseen.length === 1 ? `Novidades da versão ${unseen[0]}` : 'Novidades desde sua última visita');
      }
    }
    localStorage.setItem('lastSeenVersion', version);
  }
  checkPatchNotes();
})();
