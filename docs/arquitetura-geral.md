# Arquitetura geral

O Private Sharing é formado por quatro partes, cada uma com seu próprio
ciclo de deploy e código:

1. **`client/`** — o app Electron que a galera instala no Windows. É onde
   mora a UI, a captura de tela (`getDisplayMedia`), as conexões WebRTC e o
   módulo nativo de áudio por app.
2. **`server/`** — o servidor de sinalização (Node + `ws`). Não participa do
   vídeo/áudio em si, só troca as mensagens WebRTC (oferta, resposta,
   candidatos ICE) entre os participantes de uma sala e controla presença,
   salas e chat.
3. **`client/native/audio_mixer/`** — um módulo nativo C++ (node-addon) que
   usa APIs do Windows pra capturar o áudio de um processo específico,
   permitindo bloquear o som de um app só na transmissão.
4. **`discord-activity/`** — um protótipo que permite assistir à tela
   compartilhada de dentro de uma chamada de voz do Discord, sem precisar ter
   o app instalado. Tem seu próprio client (a Activity, um iframe que roda
   dentro do Discord) e seu próprio server (uma ponte entre a Activity e o
   servidor de sinalização de verdade).

## Por que essa divisão

O desenho principal é **mesh P2P via WebRTC**: cada app Electron que está
assistindo abre uma conexão direta com cada app Electron que está
transmitindo. O servidor de sinalização nunca vê o conteúdo do
compartilhamento — só serve pra dois peers descobrirem um ao outro e
negociarem a conexão (SDP/ICE). Isso é bom pra grupos pequenos (funciona bem
até uns 4-5 por sala) e mantém o servidor leve, mas não escala como um SFU
(ver limitações no README da raiz).

A Discord Activity existe porque nem todo mundo que quer só *assistir* tem
(ou quer instalar) o app. Só que o iframe da Activity roda num sandbox do
Discord com restrições de rede — ele não consegue abrir WebSocket pra
qualquer host, só pros que o Developer Portal mapeia. Por isso existe a
"ponte" (`discord-activity/server/`): ela é o único host que a Activity pode
falar, e por trás repassa tudo pro servidor de sinalização de verdade. Do
lado de quem está compartilhando, o app Electron detecta que tem gente
assistindo pela Activity e liga um pipeline de WebCodecs pra codificar a
tela e mandar como chunks binários — ver `docs/discord-activity.md` para o
fluxo completo.

## Fluxo de uma sessão típica

1. Duas pessoas abrem o app Electron e entram (ou criam) a mesma sala,
   identificada por um código curto, no servidor de sinalização.
2. Uma delas clica em "Compartilhar minha tela". O Electron abre o seletor
   de tela/janela nativo, captura o stream com `getDisplayMedia`, mistura o
   áudio (loopback do Windows + áudio por app via `audio_mixer`, se
   configurado) e avisa o servidor (`start-share`).
3. O servidor avisa a sala inteira (mensagem `presence`) que essa pessoa está
   transmitindo.
4. Quem quer assistir clica no ícone de olho ao lado do nome. O app dela
   manda `requestOffer` pro app de quem compartilha, via sinalização; os dois
   trocam SDP/ICE e abrem uma `RTCPeerConnection` direta.
5. O vídeo/áudio passa a fluir P2P. O servidor de sinalização só continua
   vivo pra: chat, presença, heartbeat e, se alguém entrar pela Discord
   Activity, relay dos chunks codificados.

## Onde cada parte roda hoje

Ver detalhes completos em `docs/infraestrutura.md`. Resumo:

- `server/` (sinalização) + `discord-activity/server/` (ponte): mesmo VPS
  Vultr, acessados via um domínio `nip.io` apontando pro IP do servidor.
- `client/` (app Electron): distribuído como instalador `.exe` via GitHub
  Releases, com auto-update pelo `electron-updater`.
- `discord-activity/client/`: servido pela própria ponte
  (`discord-activity/server/`) em produção, como build estático do Vite.
