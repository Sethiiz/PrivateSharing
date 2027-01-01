# App Electron (`client/`)

## Estrutura de pastas

```
client/
  src/
    main/          processo principal (Node, acesso ao SO)
      main.js
      preload.js          # ponte pra janela principal
      picker-preload.js    # ponte pra janela do seletor de tela
    renderer/      processo de renderização (a UI)
      index.html
      picker.html
      *.js          módulos TDG.* — ver docs/modulos-renderer.md
      app.css, ds/styles.css
    static/         ícones, imagens e SVGs (temas sazonais inclusive)
  native/
    audio_mixer/    módulo nativo C++ — ver docs/audio-mixer-nativo.md
  package.json      scripts, build config do electron-builder
```

## Processo principal (`src/main/main.js`)

Responsabilidades:

- **Janela principal**: cria a `BrowserWindow` de 1100x720 com
  `contextIsolation: true` e `nodeIntegration: false` (a renderer não tem
  acesso direto a Node; tudo passa pelo preload). Desliga
  `backgroundThrottling` de propósito — sem isso o Chromium reduz
  timers/`requestAnimationFrame` quando a janela perde o foco, o que
  derrubava a performance de quem está compartilhando assim que troca de
  janela.
- **Seletor de tela/janela** (`pickSource`): abre uma janela modal própria
  (`picker.html`, via `picker-preload.js`) que lista as telas/janelas
  disponíveis (`desktopCapturer.getSources`) com miniaturas. É registrado
  como `setDisplayMediaRequestHandler` da sessão, com `useSystemPicker:
  true` — ou seja, em plataformas com seletor nativo (estilo Discord/Teams)
  o Windows mostra o dele primeiro; esse picker próprio é o fallback.
- **Mixer de áudio por app**: os handlers IPC `audio-mixer:*` (ver abaixo)
  fazem a ponte entre o módulo nativo (`audio_mixer`) e a renderer, incluindo
  resolver nome/ícone de cada processo via PowerShell
  (`Get-Process | ConvertTo-Json`) e cachear esse resultado (`processInfoCache`)
  pra não reabrir um PowerShell a cada poll de 2s. O próprio app (main,
  renderer, processos utilitários do Electron) é sempre excluído da lista —
  evita microfonia e não dá nem a opção de desmutar.
- **Auto-updater**: usa `electron-updater` com `autoDownload: true` e
  `autoInstallOnAppQuit: false` — a atualização baixa sozinha em segundo
  plano, mas só instala quando o usuário clica no banner/botão. Checa ao
  abrir o app e depois a cada hora (`UPDATE_CHECK_INTERVAL_MS`). Loga tudo
  via `electron-log` (útil pra depurar problema de update — ver README da
  raiz).
- **Ícone dinâmico por tema**: `app-icon:set` troca o ícone da janela
  (`mainWindow.setIcon`) entre o padrão e os temas sazonais (Halloween,
  Natal) — os arquivos ficam em `src/static/icons/` e `src/static/images/`.

## IPC exposto via preload

`src/main/preload.js` expõe, via `contextBridge`, três objetos globais pra
renderer:

- `window.audioMixer` — `listSessions`, `startCapture`, `stopCapture`,
  `stopAll`, `onChunk`, `onEnded`.
- `window.appUpdater` — `onDownloaded`, `install`, `checkNow`.
- `window.appInfo` — `getVersion`.
- `window.appIcon` — `set(mode)`.

`src/main/picker-preload.js` expõe `window.picker` (`getSources`, `choose`,
`cancel`) só pra janela do seletor de tela.

## Renderer

A renderer não usa bundler — cada módulo `TDG.*` é um `<script>` simples
carregado em ordem no `index.html` (ver a lista de `<script>` no fim do
arquivo). A ordem importa: módulos que dependem de outro (ex.: `webrtc.js`
usa `TDG.settings` e `TDG.signaling`) são carregados depois deles.
`renderer.js` é o último — ele junta tudo, controla a troca entre a tela de
lobby e a tela de sala, e escuta os eventos dos outros módulos pra
re-renderizar a UI. Detalhe de cada módulo em
[`docs/modulos-renderer.md`](./modulos-renderer.md).

## Build e empacotamento

Ver [`docs/build-e-distribuicao.md`](./build-e-distribuicao.md) para o passo
a passo de build/dist/publish. Resumo: `electron-builder` gera um instalador
NSIS (`win.target: nsis`), publica pra GitHub Releases
(`Sethiiz/PrivateSharing`), e a lista `build.files` no `client/package.json`
define exatamente quais arquivos entram no pacote final (cuidado ao
adicionar um módulo novo: se não estiver nessa lista, não vai pro `.exe`).
