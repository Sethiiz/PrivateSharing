# Documentação do Private Sharing

Esse é o índice da documentação técnica do projeto. O `README.md` da raiz
continua sendo o ponto de entrada rápido (setup, como rodar, troubleshooting
de instalação) — aqui a gente entra em mais profundidade em cada parte.

## Mapa dos documentos

- [`arquitetura-geral.md`](./arquitetura-geral.md) — visão de 30000 pés: as
  quatro grandes partes do projeto e como conversam entre si.
- [`app-electron.md`](./app-electron.md) — o app `client/`: processo main vs
  renderer, IPC, preload, seletor de tela, auto-updater, ícone dinâmico por
  tema.
- [`modulos-renderer.md`](./modulos-renderer.md) — cada módulo `TDG.*` do
  renderer, o que faz e do que depende.
- [`audio-mixer-nativo.md`](./audio-mixer-nativo.md) — o módulo nativo em C++
  que faz o "Áudio por app", como compilar e recompilar.
- [`servidor-sinalizacao.md`](./servidor-sinalizacao.md) — o protocolo
  WebSocket do `server/`, lógica de salas, onde roda hoje.
- [`discord-activity.md`](./discord-activity.md) — o protótipo que permite
  assistir a tela direto de dentro do Discord, sem instalar o app.
- [`infraestrutura.md`](./infraestrutura.md) — onde cada peça roda hoje,
  domínios/URLs e variáveis de ambiente relevantes.
- [`build-e-distribuicao.md`](./build-e-distribuicao.md) — como rodar em dev,
  empacotar, publicar e versionar.

## Como as peças se conectam

```
┌─────────────────────┐        WebSocket (sinalização)        ┌──────────────────────────┐
│   App Electron A     │ ───────────────────────────────────▶ │  Servidor de sinalização  │
│  (client/, Windows)  │ ◀─────────────────────────────────── │   (server/, Node + ws)    │
└──────────┬───────────┘                                      │  VPS Vultr, wss://…nip.io │
           │                                                   └─────────────┬─────────────┘
           │ WebRTC (vídeo/áudio P2P, via STUN/TURN)                         │ WebSocket
           ▼                                                                 ▼
┌──────────────────────┐                                      ┌──────────────────────────────┐
│   App Electron B      │                                     │  Ponte da Discord Activity    │
│  (outro peer na sala) │                                     │  (discord-activity/server/)   │
└───────────────────────┘                                     └──────────────┬────────────────┘
                                                                               │ WebSocket (relay de
                                                                               │ chunks de vídeo/áudio)
                                                                               ▼
                                                                ┌──────────────────────────────┐
                                                                │  Discord Activity (iframe)    │
                                                                │  discord-activity/client/     │
                                                                │  espectador dentro do Discord  │
                                                                └────────────────────────────────┘
```

Resumo:

- O **vídeo entre dois apps Electron** (peer compartilhando e peer assistindo)
  vai direto, P2P, via WebRTC. O servidor de sinalização só troca as
  mensagens de "oferta/resposta/candidato ICE" no início — depois disso ele
  não vê mais o conteúdo do compartilhamento.
- Quem quer assistir **sem instalar o app**, de dentro de uma chamada de voz
  do Discord, usa a Discord Activity. Como o navegador embutido da Activity
  não fala WebSocket direto com qualquer host, a Activity conversa com uma
  **ponte** própria (`discord-activity/server/`), que por sua vez se conecta
  no mesmo servidor de sinalização. Quem está compartilhando a tela (no app
  Electron) também manda pra esse mesmo servidor, como chunks de vídeo/áudio
  já codificados (WebCodecs), só enquanto tiver alguém assistindo pela
  Activity.
- O módulo nativo de áudio (`client/native/audio_mixer/`) não aparece nesse
  diagrama porque é local — ele só mixa o áudio de apps específicos do
  Windows antes de entrar na faixa que vai pro WebRTC.
