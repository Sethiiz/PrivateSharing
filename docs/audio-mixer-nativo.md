# Módulo nativo de áudio (`client/native/audio_mixer/`)

## Por que existe

O botão "Áudio por app" deixa bloquear o som de um aplicativo específico só
na transmissão (ex.: silenciar uma notificação do Discord ou uma música sem
parar de ouvir o resto). Isso não dá pra fazer só com APIs web — precisa de
captura de áudio por processo, uma técnica do Windows 10/11 (a mesma usada
pelo "Go Live" do Discord). Por isso existe um módulo nativo em C++,
compilado como addon do Node/Electron.

É **Windows-only**. Não tem fallback pra macOS/Linux — o app nem abre sem o
`.node` compilado, porque `main.js` importa o módulo logo no topo do
arquivo.

## Estrutura

```
client/native/audio_mixer/
  binding.gyp       # config de build (node-gyp)
  index.js          # module.exports = require('./build/Release/audio_mixer.node')
  package.json
  src/
    addon.cc            # bindings N-API (ponte JS <-> C++)
    session_list.cc/.h   # enumera sessões de áudio ativas (PIDs)
    process_capture.cc/.h # captura de loopback por processo (WASAPI)
```

Usa `node-addon-api` (N-API) e linka contra `ole32`, `oleaut32`, `mmdevapi`
e `avrt` — bibliotecas do Windows pra COM e pra API de áudio (WASAPI).

## Como é chamado

- **Do processo principal** (`client/src/main/main.js`): importa o módulo
  direto (`require('.../native/audio_mixer')`) e expõe via IPC:
  `audio-mixer:list-sessions` (lista PIDs com áudio ativo, resolvendo
  nome/ícone de cada processo via PowerShell), `audio-mixer:start`/`:stop`
  (inicia/para a captura de um PID, repassando os chunks de samples pra
  renderer via `audio-mixer:chunk`) e `audio-mixer:stop-all`.
- **Da renderer** (`client/src/renderer/audiomixer.js`): via
  `window.audioMixer` (exposto pelo `preload.js`), monta esses chunks PCM
  num `AudioContext` e mistura com ganho ajustável por processo — ver
  [`docs/modulos-renderer.md`](./modulos-renderer.md#audiomixerjs--tdgaudiomixer).

## Como compilar / recompilar

**Não precisa pra só rodar um `.exe` já gerado.** Só é necessário se for
desenvolver/mexer no C++, ou depois de clonar o repositório (o binário
compilado é gitignorado de propósito — é específico da máquina e da versão
do compilador).

Pré-requisito: Visual Studio Build Tools com o workload "Desktop development
with C++":

```powershell
winget install --id Microsoft.VisualStudio.2022.BuildTools -e --silent `
  --override "--wait --quiet --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"
```

Depois, toda vez que mexer em algo dentro de `src/`:

```bash
cd client/native/audio_mixer
npx node-gyp rebuild          # compila contra o Node do sistema — rápido, bom pra achar erro de compilação
cd ../..
npx electron-rebuild -f -w audio_mixer --module-dir native/audio_mixer   # recompila pro ABI do Electron
```

O `node-gyp rebuild` é só pra validar que o C++ compila rápido contra o Node
normal; o que o app realmente usa em produção é o resultado do
`electron-rebuild`, porque o Electron roda numa versão de V8/Node diferente
(ABI diferente) da que está instalada no sistema.

## Empacotamento

O binário final (`build/Release/audio_mixer.node`) precisa estar listado
explicitamente em `build.files` no `client/package.json` pra entrar no
instalador — junto com `index.js` e `package.json` do próprio módulo. Se
esquecer de incluir, o `.exe` gerado abre e quebra na hora (erro ao
`require` o módulo).

## Troubleshooting

- **App não abre / erro ao importar o módulo**: o `.node` não foi compilado
  pra essa máquina/versão de Electron. Roda o passo de recompilação acima.
- **Áudio de um app específico não aparece na lista**: a sessão de áudio do
  Windows pode aparecer e sumir da enumeração o tempo todo (até um instante
  de silêncio já tira o app da lista) — o `audiomixer.js` da renderer lida
  com isso só adicionando sessões novas no refresh, nunca removendo pela
  ausência; quem decide que a captura realmente parou é o próprio módulo
  nativo, via callback de "encerrou sozinho" (`onEnded`).
- **O próprio app aparece na lista / causa microfonia**: não deveria — o
  processo principal filtra a si mesmo comparando o caminho do executável
  (`process.execPath`) com o de cada PID encontrado, antes de mandar a lista
  pra renderer.
