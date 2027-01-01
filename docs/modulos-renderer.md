# Módulos do renderer (`TDG.*`)

Toda a UI do app (`client/src/renderer/`) é dividida em módulos que vivem
dentro de `window.TDG`. Não tem bundler nem sistema de módulos real — cada
arquivo é um `<script>` carregado direto no `index.html`, na ordem certa pra
quem depende de quem já existir. O padrão de cada módulo é uma IIFE que
retorna um objeto com a API pública:

```js
window.TDG = window.TDG || {};
TDG.nomeDoModulo = (() => {
  // estado privado, funções privadas
  return { /* API pública */ };
})();
```

Ordem de carregamento no `index.html` (importa — reflete as dependências):

```
settings.js → theme.js → patchnotes.js → signaling.js → audiomixer.js →
webrtc.js → activityRelay.js → updaterUi.js → chat.js → patchNotesUi.js →
configPanel.js → mosaic.js → peersPanel.js → christmasEgg.js → renderer.js
```

## `settings.js` — `TDG.settings`

Camada fina sobre `localStorage`. Guarda e lê: URL do servidor de
sinalização (`DEFAULT_SIGNAL_URL` é `wss://64-177-209-217.nip.io/signal`),
configuração de TURN, qualidade de compartilhamento, se a sidebar está
recolhida, tema escolhido e se os temas secretos (Halloween/Natal) já foram
desbloqueados. Não depende de nenhum outro módulo — é o primeiro a
carregar.

## `theme.js` — `TDG.theme`

Define os presets de tema (`PRESETS`: roxo, azul, verde, vermelho, laranja,
rosa, Halloween, Natal) e aplica um deles trocando variáveis CSS
(`--color-accent`, `--color-bg` etc.) na raiz do documento. Gera as rampas de
tonalidade (100-900, claro pro escuro) a partir da cor de destaque via
conversão HSL — então um tema novo só precisa de uma cor base, o resto é
calculado.

## `patchnotes.js` — `TDG.patchNotes`

Não é bem um módulo com lógica — é só um objeto `{ '1.0.2': [...], '1.0.3':
[...], ... }` com uma entrada por versão publicada. Cada `pnpm run publish`
que tiver novidade pro usuário final ganha uma linha aqui. `patchNotesUi.js`
é quem lê isso.

## `signaling.js` — `TDG.signaling`

O cliente WebSocket que fala com `server/server.js`. Mantém a conexão viva
com um heartbeat próprio (ping a cada 25s, fecha se não vier pong em 10s,
reconecta 2s depois de cair) e expõe um barramento de eventos simples
(`on`/`emit`) pros outros módulos escutarem: `connecting`, `connected`,
`disconnected`, `reconnected`, `welcome`, `joined`, `join-error`,
`room-list`, `presence`, `chat`, `signal`. Expõe `send`/`sendBinary` (usado
pelo relay da Activity pra mandar chunks de mídia) e os comandos de alto
nível (`joinRoom`, `leaveRoom`, `sendChat`).

## `audiomixer.js` — `TDG.audioMixer`

Mistura, via Web Audio API, o áudio de múltiplos processos do Windows numa
única `MediaStreamTrack` pra entrar no WebRTC. Cada processo vira um
`GainNode` (ganho 0 = bloqueado, 1 = liberado); os chunks PCM chegam via
`window.audioMixer.onChunk` (exposto pelo preload, vindo do módulo nativo) e
são tocados em sequência, agendando o próximo buffer a partir de onde o
anterior terminou (`entry.nextStart`) pra não ter buraco nem sobreposição.
Faz polling a cada 2s pra descobrir processos novos com áudio
(`refreshSessions`), mas nunca remove uma sessão só porque ela sumiu
momentaneamente da enumeração do Windows — quem manda parar de verdade é o
próprio módulo nativo, via `onEnded`, quando o processo encerra. Depende de
`window.audioMixer` (exposto pelo preload) e é consumido por `webrtc.js`
(que pede a faixa de áudio final) e pela UI em `renderer.js` (que monta a
grade de apps clicáveis).

## `webrtc.js` — `TDG.webrtc`

O coração da transmissão P2P. Duas responsabilidades separadas:

- **Transmitir** (`startSharing`, `switchScreen`, `stopSharing`): captura a
  tela com `getDisplayMedia`, mistura o áudio via `TDG.audioMixer`, e abre
  uma `RTCPeerConnection` por espectador (`broadcastConnections`), cada uma
  recebendo uma oferta (`createOfferFor`).
- **Assistir** (`watchAll`, `startWatching`, `stopWatching`): abre uma
  `RTCPeerConnection` por transmissor que o usuário escolheu assistir
  (`watchConnections`), pede uma oferta (`requestOffer`) e reage a
  falha/queda com retry exponencial (até 5 tentativas, emitindo
  `watch-reconnecting` / `watch-recovered` / `watch-gave-up`).

Os candidatos ICE carregam um campo `role` (`'broadcast'` ou `'watch'`) pra
resolver um caso específico: duas pessoas podem compartilhar a tela uma pra
outra ao mesmo tempo, então cada par de usuários pode ter *duas* conexões
simultâneas, e sem essa marcação o candidato ia sempre pra conexão errada
(bug real, corrigido — ver commit `8cffe1b`).

Também roda um loop de estatísticas (`pollStats`, a cada 2s) que lê
`RTCPeerConnection.getStats()` e emite `stats` com rota (P2P ou via TURN),
RTT, perda de pacote, fps e kbps — é o que alimenta os números da sidebar e
de cada tile do mosaico.

Depende de `TDG.settings` (config de TURN e qualidade) e `TDG.signaling`
(enviar/receber sinalização); é consumido por `activityRelay.js`,
`mosaic.js` e `peersPanel.js`.

## `activityRelay.js` — `TDG.activityRelay`

Liga só quando tem pelo menos um espectador assistindo pela Discord Activity
(`watcherCount > 0`, vindo de `presence.activityWatcherCount`) **e** o
usuário está transmitindo. Quando ativo, usa `VideoEncoder`/`AudioEncoder`
(WebCodecs) pra codificar a tela (vp8, 15fps, ~1.2Mbps) e o áudio (opus,
~64kbps) e manda cada chunk pro servidor de sinalização como um par de
mensagens (`media-chunk-meta` em JSON + o binário cru logo em seguida, via
`TDG.signaling.sendBinary`). Tem uma tolerância de 4s (`STOP_GRACE_MS`) antes
de desligar o encoder quando o espectador cai — evita religar do zero a cada
soluço de rede da Activity.

Detalhe de implementação importante: o vídeo não é lido direto da track de
captura de tela. Em vez disso, a track é desenhada num `<video>` +
`<canvas>` escondidos e o `MediaStreamTrackProcessor` lê os frames *daí* —
ler a track original duas vezes (uma pro WebRTC, outra pro encoder da
Activity) fazia os dois consumidores disputarem frames da mesma sessão do
Windows Graphics Capture e quebrava a captura de verdade (erros
`ProcessFrame failed`, visto testando dentro do Discord).

Depende de `TDG.webrtc` (pra saber se está compartilhando e pegar a stream
local) e `TDG.signaling` (presença e envio). Ver
[`docs/discord-activity.md`](./discord-activity.md) pro fluxo completo do
outro lado (a Activity decodificando).

## `updaterUi.js` — `TDG.updaterUi`

Controla o banner de atualização no topo (aparece quando
`window.appUpdater.onDownloaded` dispara) e o botão manual "Verificar
atualizações" em Configurações. Sem estado próprio além do DOM; só
orquestra `window.appUpdater` (exposto pelo preload).

## `chat.js` — `TDG.chatUi`

Chat de texto da sala. Renderiza mensagens recebidas via
`TDG.signaling.on('chat', ...)`, manda novas com Enter, e limita o histórico
visível a 300 mensagens pra não deixar o DOM crescer sem fim numa sala
aberta por muito tempo.

## `patchNotesUi.js` — `TDG.patchNotesUi`

Lê `TDG.patchNotes` e monta o diálogo de "Novidades". Guarda em
`localStorage` (`lastSeenVersion`) a última versão que o usuário já viu; ao
abrir o app depois de atualizar, mostra só as notas das versões que ele
pulou (não só a última) — pensado pra quem não abre o app toda hora.

## `configPanel.js` — `TDG.configPanel`

O painel de Configurações inteiro: URL do servidor de sinalização (com
botão "Testar" que abre um WebSocket de teste e espera a mensagem
`welcome`), TURN próprio, qualidade do compartilhamento, seletor de tema
(monta os swatches dinamicamente a partir de `TDG.theme.PRESETS`) e os dois
temas secretos. Também guarda a lógica de desbloqueio do tema de Halloween
(clique no ícone de abóbora da sidebar) e expõe `unlockChristmasTheme()`,
chamada por `christmasEgg.js`.

## `mosaic.js` — `TDG.mosaicPanel`

Renderiza o grid de telas (a sua, se estiver transmitindo, + a de cada
pessoa que você escolheu assistir) e os números da sidebar (rota, latência,
perda). Cada tile tem botão de tela cheia e, pras telas remotas, botão de
mute individual. Calcula o tamanho de cada tile (`tileBasis`) com base em
quantos estão ativos, pra formar um grid quadrado-ish. Escuta eventos de
`TDG.webrtc` (`watch-track`, `watch-stopped`, `watch-reconnecting`,
`watch-recovered`, `watch-gave-up`, `stats`) e expõe um callback (`on`) pra
`renderer.js` saber quando precisa re-renderizar.

## `peersPanel.js` — `TDG.peersPanel`

A lista de pessoas na sala (sidebar direita) e os banners de "fulano está
transmitindo" que aparecem em cima do mosaico. Controla *quem* o usuário
decidiu assistir (`includedWatch`) e chama `TDG.webrtc.watchAll` sempre que
isso muda. Também decide o avatar de cada pessoa — normalmente a inicial do
nome, mas no tema de Natal vira a foto do "Cue Natalino" (easter egg).

## `christmasEgg.js` — `TDG.christmasEgg`

Easter egg: sempre que a hora ou o minuto do relógio do sistema contém o
dígito 4, um personagem (`#xmasPeek`) aparece espiando num canto da tela.
Clicar nele chama `TDG.configPanel.unlockChristmasTheme()`. Depois de
desbloqueado, nunca mais aparece — já cumpriu o papel de segredo. Reavalia a
cada 15s.

## `renderer.js` (sem namespace próprio)

Não é um módulo `TDG.*` — é o script final que amarra tudo: troca entre
lobby e sala, diálogos de criar/entrar em sala (com ou sem senha), o botão
de compartilhar/parar, a grade de "Áudio por app", o indicador de status da
sinalização, e a função `render()` que decide o que mostrar (vazio, erro de
reconexão ou mosaico) toda vez que qualquer módulo emite uma mudança.
Também é quem chama `signaling.connect()` no final, disparando tudo.

## `picker.js` / `picker.html`

Script separado, carregado só pela janela do seletor de tela (não faz parte
da cadeia de `<script>` do `index.html` principal). Lista telas e janelas
recebidas de `window.picker.getSources()` (exposto pelo
`picker-preload.js`) em duas grades (telas e janelas) com miniatura, e
chama `window.picker.choose(id)` ou `.cancel()`.
