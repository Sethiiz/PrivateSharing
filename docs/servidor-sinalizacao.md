# Servidor de sinalização (`server/`)

## O que é e o que não é

Um servidor Node (`server.js`, ~300 linhas) usando só a lib `ws` — sem
framework, sem banco de dados, tudo em memória. Ele **não participa do
vídeo/áudio**: a transmissão em si é WebRTC P2P direto entre os apps
Electron. O servidor existe pra:

- gerenciar salas (criar, listar, entrar, sair, senha);
- repassar mensagens de sinalização WebRTC (SDP/ICE) entre os dois lados de
  uma conexão;
- repassar chat de texto dentro de uma sala;
- repassar presença (quem está na sala, quem está transmitindo, quantos
  espectadores de Discord Activity tem);
- fazer o relay bruto dos chunks de vídeo/áudio codificados pra quem assiste
  via Discord Activity (ver [`docs/discord-activity.md`](./discord-activity.md)).

Tudo fica em memória (`Map`s); reiniciar o processo derruba todas as salas
ativas. Não tem persistência nem histórico.

## Estado em memória

- `clients: Map<id, { ws, name, roomId, broadcasting, activityWatching }>` —
  um registro por conexão WebSocket.
- `rooms: Map<roomId, { members: Set<id>, passwordHash: string|null }>`.
- `instanceRooms: Map<instanceId, { roomId, password }>` — associa uma
  sessão de Discord Activity (canal de voz) a uma sala, pra que só a
  primeira pessoa que abrir a Activity naquele canal precise digitar o
  código; o resto entra direto (ver `activity-instance-lookup` abaixo).

`roomId` é normalizado (`sanitizeRoomId`): minúsculas, só `a-z0-9-`, até 30
caracteres. Senha nunca é guardada em texto puro — só o hash SHA-256.

## Protocolo (mensagens JSON, tipo `msg.type`)

| Tipo | Direção | Descrição |
|---|---|---|
| `welcome` | servidor → cliente | Mandado na conexão, com o `id` atribuído. |
| `ping` / `pong` | cliente ↔ servidor | Heartcheck de aplicação (além do ping/pong nativo do WebSocket usado pro *heartbeat* do servidor — ver abaixo). |
| `join-room` | cliente → servidor | `{ roomId, name, password }`. Cria a sala se não existir. |
| `joined` | servidor → cliente | Confirma entrada, com o `roomId` sanitizado. |
| `join-error` | servidor → cliente | `{ reason: 'wrong-password' }`. |
| `leave-room` | cliente → servidor | Sai da sala atual. |
| `set-name` | cliente → servidor | Atualiza o nome exibido. |
| `room-list` | servidor → clientes fora de sala | Lista de salas ativas (`id`, `count`, `hasPassword`), pra mostrar no lobby. |
| `presence` | servidor → sala | Lista de quem está na sala (`id`, `name`, `broadcasting`) + `activityWatcherCount`. Mandado toda vez que algo muda (entrar, sair, começar/parar de transmitir). |
| `start-share` / `stop-share` | cliente → servidor | Marca/desmarca o cliente como transmitindo. |
| `activity-watch` / `activity-unwatch` | cliente → servidor | Usado pelo cliente da Discord Activity pra se marcar como espectador (conta pro relay de mídia). |
| `activity-instance-lookup` | cliente → servidor | `{ instanceId }` — pergunta se já tem sala associada a essa sessão da Activity. Responde com `activity-instance-info`. |
| `activity-instance-join` | cliente → servidor | `{ instanceId, roomId, password }` — registra a associação (quem digitou o código primeiro). |
| `chat` | cliente ↔ servidor | Texto de até 500 caracteres; o servidor repassa pra sala toda com `from`, `name`, `at`. |
| `signal` | cliente ↔ servidor | `{ to, data }` — envelope genérico de sinalização WebRTC (SDP, candidato ICE, ou flags como `requestOffer`/`stopWatching`); o servidor só repassa pro `to` se ele estiver na mesma sala. |
| `media-chunk-meta` | cliente → servidor → espectadores Activity | Metadados (codec, timestamp, tipo de chunk) do próximo frame binário — ver doc da Activity. |

Além disso, qualquer mensagem **binária** recebida de quem está transmitindo
é repassada crua pra quem estiver com `activityWatching: true` na mesma
sala — é o chunk de vídeo/áudio já codificado (ver
[`docs/discord-activity.md`](./discord-activity.md)).

## Heartbeat

Dois níveis, propositalmente redundantes:

- **Nível de aplicação**: o client Electron manda `{type: 'ping'}` a cada
  25s e espera `pong` em até 10s, senão fecha e reconecta
  (`client/src/renderer/signaling.js`).
- **Nível de protocolo WebSocket**: o servidor manda `ws.ping()` nativo a
  cada 30s pra todo mundo e derruba (`terminate()`) quem não respondeu desde
  o ping anterior (`ws.isAlive`). Existe porque, sem isso, uma conexão podia
  "morrer" silenciosamente (proxy, sono do SO etc.) sem o servidor perceber,
  deixando a sala com um fantasma.

## Onde roda hoje

VPS Vultr, atrás de um domínio `nip.io` (resolve o IP do servidor sem
precisar de domínio próprio comprado). Mais detalhes, incluindo o histórico
de por que saiu do Render, em
[`docs/infraestrutura.md`](./infraestrutura.md).
