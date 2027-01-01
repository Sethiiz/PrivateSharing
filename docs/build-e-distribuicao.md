# Build, dev e distribuição

## App Electron (`client/`)

### Rodar em desenvolvimento

```bash
cd client
pnpm install
pnpm start
```

Precisa do servidor de sinalização rodando também (`cd server && pnpm install
&& pnpm start`, escuta na porta 8080 por padrão), ou apontar em
Configurações pro servidor já hospedado — sem um servidor respondendo o app
abre mas não consegue conectar em nenhuma sala.

Também precisa do módulo nativo de áudio já compilado pra essa máquina —
ver [`docs/audio-mixer-nativo.md`](./audio-mixer-nativo.md). Sem o `.node`
compilado, o app quebra ao abrir.

### Gerar o instalador

```bash
cd client
pnpm run dist      # gera client/dist/Private Sharing Setup <versão>.exe, só local
pnpm run publish   # gera e publica como release no GitHub (Sethiiz/PrivateSharing)
```

Funciona melhor rodando numa máquina Windows de verdade (em Linux/Mac
precisaria de `wine`). `pnpm run publish` exige autenticação com o GitHub
configurada no ambiente (token com permissão de criar release no repositório).

O que entra no pacote final é controlado pela lista `build.files` em
`client/package.json` — ao adicionar um arquivo novo (um módulo `TDG.*`, um
ícone, um asset), lembre de incluir o caminho ali, senão o instalador sai
sem ele.

### Versionamento e patch notes

A versão vem de `client/package.json` (`version`). Cada release que tem algo
pra avisar o usuário final ganha uma entrada em
`client/src/renderer/patchnotes.js` (`TDG.patchNotes`), com a mesma chave de
versão — é o que a tela de "Novidades" mostra pra quem atualizou. Nem toda
versão precisa de patch note (algumas são só testes internos do fluxo de
build/update, documentados como tal no próprio arquivo).

Fluxo normal pra uma release com novidade:
1. Sobe a `version` em `client/package.json`.
2. Adiciona a entrada correspondente em `patchnotes.js`.
3. `pnpm run publish` dentro de `client/`.

### Troubleshooting de build (ver também o README da raiz)

O README da raiz tem o passo a passo detalhado pros problemas mais comuns
de instalação/build nessa máquina:
- `pnpm run dist` falhando com "Cannot create symbolic link" (precisa do
  Modo de Desenvolvedor do Windows ativado, ou rodar como Administrador).
- `pnpm start` falhando com "Electron failed to install correctly" (zip do
  Electron baixado mas não extraído — tem o passo manual de extração).
- App instalado dando "Cannot find module 'fs-extra'" (problema de hoisting
  de dependências transitivas do pnpm — o `client/.npmrc` com
  `node-linker=hoisted` existe pra isso, mas às vezes precisa forçar
  `pnpm install --config.node-linker=hoisted`).

## Servidor de sinalização (`server/`)

Sem build — é só Node puro:

```bash
cd server
pnpm install
pnpm start   # node server.js, porta 8080 por padrão (PORT)
```

Deploy em produção: sobe os arquivos pro VPS e roda `pnpm start` atrás de um
proxy reverso com HTTPS/WSS (ver
[`docs/infraestrutura.md`](./infraestrutura.md)). Vale manter o processo
vivo com algo como `pm2` ou um serviço do `systemd` (não documentado aqui
porque não foi confirmado como está configurado hoje no VPS).

## Discord Activity (`discord-activity/`)

Ver [`discord-activity/README.md`](../discord-activity/README.md) para o
passo a passo completo de setup local (criar o app no Developer Portal,
variáveis de ambiente, túnel com `cloudflared` pra testar). Resumo de
comandos:

```bash
# server (a ponte)
cd discord-activity/server
pnpm install
pnpm start          # dev: sobe a ponte + Vite em modo middleware, porta 3000

# build de produção da Activity em si
cd discord-activity/client
pnpm install
pnpm run build      # gera discord-activity/client/dist, servido pelo server em produção (NODE_ENV=production)
```

Em produção, o server da ponte serve o build estático do client
(`NODE_ENV=production`) em vez de rodar o Vite em modo dev — por isso o
`client` precisa ser buildado antes de subir o server em produção.
