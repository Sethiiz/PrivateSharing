# Discord Activity (`discord-activity/`)

Esse documento resume o que já está em
[`discord-activity/README.md`](../discord-activity/README.md) (que é a
fonte mais confiável sobre como configurar e testar isso do zero — leia ele
pra passo a passo de setup) e complementa com a arquitetura de como isso se
liga ao resto do projeto, hoje já em uso em produção (não é mais só um
teste, entrou com a versão 1.1.0).

## O que é

Uma forma de assistir à tela que alguém está compartilhando no Private
Sharing **direto de dentro do Discord**, num canal de voz, sem precisar
instalar o app — a pessoa clica no ícone de atividades do canal, abre a
Activity, digita o código da sala (ou escolhe de uma lista) e já vê a tela.
Quem está compartilhando continua usando o app Electron normalmente; não
precisa saber que tem gente assistindo pela Activity.

## Por que não é só WebRTC direto

O código da Activity roda dentro de um iframe controlado pela Discord, num
sandbox do Chromium com rede restrita: ele só consegue falar com hosts que o
Developer Portal mapeou explicitamente (**URL Mappings**). Isso inviabiliza
WebRTC P2P de verdade de dentro da Activity (não dá pra abrir conexão
arbitrária pra qualquer peer) e também um WebSocket direto pro servidor de
sinalização original.

A solução adotada: em vez de WebRTC, quem está compartilhando (no app
Electron) **codifica a tela com WebCodecs** (vídeo vp8 + áudio opus) e manda
os chunks já codificados pelo canal que já existe (o WebSocket de
sinalização) como mensagens binárias. O servidor de sinalização faz um
relay bruto desses chunks pra quem estiver marcado como espectador de
Activity na mesma sala. Do lado da Activity, ela decodifica os chunks com
`VideoDecoder`/`AudioDecoder` e desenha num `<canvas>`.

## As duas peças

### `discord-activity/client/`

A Activity em si — HTML/JS simples servido publicamente (sem framework,
só Vite como bundler/dev-server). Fluxo (`src/main.js`):

1. Inicializa o SDK do Discord (`@discord/embedded-app-sdk`), autentica
   (OAuth2 — troca um `code` por `access_token` via `/api/token`, que é
   resolvido pelo server).
2. Pergunta ao servidor de sinalização (`activity-instance-lookup`,
   identificada pelo `instanceId` do SDK — uma sessão por canal de voz) se
   já tem uma sala associada a essa chamada; se sim, entra direto. Senão,
   mostra a tela de escolha: digitar um código ou escolher de uma lista de
   salas ativas.
3. Ao entrar numa sala, manda `activity-watch` (conta como espectador de
   Activity pro relay) e, se essa pessoa digitou o código, registra a
   associação (`activity-instance-join`) pra quem mais entrar na mesma
   chamada de voz cair direto na mesma sala.
4. Recebe `media-chunk-meta` (texto) seguido do binário com os bytes; monta
   um `EncodedVideoChunk`/`EncodedAudioChunk` e decodifica.
5. Tem controle de volume (com persistência em `localStorage`) e um fluxo de
   "parar de assistir" com confirmação.
6. Se o SDK do Discord falhar ao inicializar (ex.: rodando fora da
   Activity, em dev local direto no navegador), cai num modo de teste
   direto, sem Activity.

### `discord-activity/server/`

A "ponte" (bridge) — um servidor Express + WebSocket
(`discord-activity/server/index.js`) com duas funções:

1. **Servir a Activity**: em produção, serve o build estático do Vite
   (`vite build`, saída em `discord-activity/client/dist`); em dev, usa o
   próprio Vite em modo middleware.
2. **Fazer a ponte de sinalização**: expõe um WebSocket em `/ws`. Cada
   conexão que a Activity abre aqui vira uma conexão espelho
   (`new WebSocket(SIGNAL_URL)`) pro servidor de sinalização de verdade — tudo
   que chega de um lado é repassado pro outro, cru, inclusive binário
   (`attachSignalingBridge`). Isso é necessário porque o Developer Portal só
   mapeia esse host (o da ponte), não o servidor de sinalização original.
3. Também expõe `/api/token`, que troca o `code` OAuth2 do Discord por um
   `access_token`, usando `CLIENT_SECRET` (que por razões óbvias não pode
   ficar no client).

`SIGNAL_URL` (variável de ambiente do server da ponte) aponta pro servidor
de sinalização real — hoje, o mesmo VPS Vultr usado pelo `server/` principal
(ver [`docs/infraestrutura.md`](./infraestrutura.md)).

## Variáveis de ambiente

Ver `discord-activity/client/.env.example` e
`discord-activity/server/.env.example` pra lista completa. Resumo (sem
valores — configure o seu próprio no Developer Portal do Discord):

- `VITE_CLIENT_ID` (client e server) — Client ID do app criado em
  https://discord.com/developers/applications.
- `CLIENT_SECRET` (só server) — nunca deve ir pro client nem pro git.
- `VITE_DIRECT_SIGNAL_URL` (client, opcional) — só usado fora da Activity
  (dev local direto no navegador).
- `VITE_BRIDGE_HOST` (client, usado em runtime mas não listado no
  `.env.example` — configure como variável de build do Vite) — host da
  ponte, usado pra `patchUrlMappings` dentro da Activity de verdade.
- `SIGNAL_URL` (server) — URL do servidor de sinalização real.
- `PORT` (server) — porta da ponte/Activity.

## Limitações conhecidas (aceitas, não é pra corrigir sem pedido)

- **Multi-broadcast quebra o relay da Activity**: se mais de uma pessoa
  transmitir ao mesmo tempo na mesma sala, o relay de chunks de mídia não
  distingue qual transmissor é qual pro espectador da Activity — limitação
  conhecida e aceita.
