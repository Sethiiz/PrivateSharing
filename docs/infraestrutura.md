# Infraestrutura

## Visão geral de onde cada peça roda hoje

| Peça | Onde roda | Como é distribuído/atualizado |
|---|---|---|
| `server/` (sinalização) | VPS Vultr | Deploy manual no VPS; processo Node de vida longa (`pnpm start`) |
| `discord-activity/server/` (ponte + Activity) | Mesmo VPS Vultr | Deploy manual; serve o build estático da Activity e a ponte WebSocket |
| `client/` (app Electron) | Máquina de cada usuário (Windows) | Instalador `.exe` via GitHub Releases, com auto-update (`electron-updater`) |
| `client/native/audio_mixer/` | Embutido no `client/`, compilado localmente | Não é deploy — é parte do build do instalador |

## Servidor de sinalização e ponte da Activity

Hoje ambos rodam no mesmo VPS da Vultr, acessados via um domínio `nip.io`
(um serviço que resolve `IP.nip.io` direto pro IP, sem precisar comprar
domínio próprio) apontando pro IP do servidor — por exemplo, o app vem
configurado por padrão com `wss://64-177-209-217.nip.io/signal` como
endereço do servidor de sinalização (`client/src/renderer/settings.js`,
constante `DEFAULT_SIGNAL_URL`). Se o servidor mudar de IP, esse valor
precisa ser atualizado ali (ou o usuário pode reapontar manualmente em
Configurações → Endereço WSS, sem precisar de uma nova versão do app).

### Por que saiu do Render

O servidor já foi hospedado no Render.com (camada grátis) — ainda dá pra ver
isso no histórico (`discord-activity/server/index.js` tem
`wss://privatesharing.onrender.com` como valor padrão de `SIGNAL_URL`,
porque aquele trecho é mais antigo que a migração). A troca pro VPS Vultr
aconteceu na versão 1.1.0 ("Servidor de sinalização migrado pra uma
infraestrutura própria, mais estável que o antigo" — `patchnotes.js`),
por causa das limitações da camada gratuita do Render (sleep por
inatividade, instabilidade). Se for atualizar `discord-activity/server/`
pra um VPS novo, lembre de configurar a variável `SIGNAL_URL` apontando pro
endereço certo — o valor padrão no código está desatualizado (ainda aponta
pro Render antigo).

### Proxy reverso / HTTPS

Por trás do `nip.io`, o servidor precisa estar atrás de um proxy reverso com
TLS (nginx ou Caddy + Let's Encrypt são as opções mais comuns) pra expor
`wss://` — o processo Node em si (`server/server.js`) só escuta HTTP puro
na porta configurada (`PORT`, padrão `8080`).

## Distribuição do app Electron

- Build e publicação via `electron-builder`, que empacota um instalador
  NSIS (`win.target: nsis`, não-`oneClick`, deixa escolher a pasta de
  instalação) e publica como release no GitHub
  (`Sethiiz/PrivateSharing`, `releaseType: release` — ou seja, já sai como
  release pública, não como draft).
- O app embutido faz `autoUpdater.checkForUpdates()` ao abrir e depois a
  cada hora, baixando a atualização sozinho em segundo plano
  (`autoDownload: true`) e só instalando quando o usuário confirma
  (banner "Atualizar" no topo).
- Ver [`docs/build-e-distribuicao.md`](./build-e-distribuicao.md) para o
  passo a passo de build/publish.

## Variáveis de ambiente e segredos

- `server/` (sinalização): só `PORT` (opcional, padrão 8080). Sem segredos.
- `discord-activity/server/`: `VITE_CLIENT_ID`, `CLIENT_SECRET`, `PORT`,
  `SIGNAL_URL` — configurados num arquivo `.env` local (não versionado; ver
  `discord-activity/server/.env.example` pros nomes das variáveis).
  `CLIENT_SECRET` é o único segredo real do projeto e fica só no servidor da
  ponte — nunca deve aparecer no client nem em nenhum commit.
- `discord-activity/client/`: `VITE_CLIENT_ID`, `VITE_DIRECT_SIGNAL_URL`,
  `VITE_BRIDGE_HOST` — variáveis de build do Vite, também em `.env` local
  (ver `discord-activity/client/.env.example`).
- `client/` (app Electron): não usa variáveis de ambiente pra configuração
  de runtime — tudo o que é configurável pelo usuário (URL do servidor,
  TURN, tema, qualidade) fica salvo em `localStorage`, editável pela tela de
  Configurações.

Se encontrar qualquer senha, token ou chave já preenchida em algum arquivo
do repositório (ex.: um `.env` commitado por engano), não copie o valor pra
nenhuma documentação — só trate como um segredo a remover/rotacionar.

## Limitações de infraestrutura

- **Mesh P2P puro, sem SFU**: a banda e o processamento de vídeo do WebRTC
  escalam com o número de espectadores simultâneos direto na máquina de quem
  compartilha. Bom pra grupos pequenos (até uns 4-5 por sala); pra mais que
  isso, precisaria migrar pra um SFU (mediasoup, LiveKit).
- **Sem TURN por padrão**: só STUN público do Google
  (`stun:stun.l.google.com:19302`). Redes com NAT/CGNAT restritivo podem
  falhar a conexão direta — a tela de Configurações permite apontar um TURN
  próprio (coturn, metered.ca) sem precisar de uma nova versão do app.
- **Tudo em memória no servidor de sinalização**: reiniciar o processo
  derruba todas as salas ativas (sem persistência, de propósito — são salas
  efêmeras).
