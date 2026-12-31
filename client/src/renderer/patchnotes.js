window.TDG = window.TDG || {};

// Uma entrada por versão publicada. Só aparece pra quem já tinha o app
// aberto numa versão anterior e atualizou — não aparece na primeira
// instalação. Adiciona uma linha nova aqui a cada `pnpm run publish`.
TDG.patchNotes = {
  '1.0.2': [
    'Atualizações agora chegam sozinhas: quando tiver uma nova versão, um botão "Atualizar" aparece no topo da sala.',
    'Corrigido: a conexão de sinalização não cai mais durante um compartilhamento longo (o que fazia a tela travar/sumir pra quem estava assistindo).',
  ],
  '1.0.3': ['Ao atualizar, agora aparece essa telinha com as novidades da versão.'],
  '1.0.5': ['Correção no empacotamento do instalador (o app não abria mais depois de atualizar).'],
  '1.0.6': ['Agora mostra a versão instalada lá embaixo em Configurações.'],
  '1.0.7': ['Nova aba de tema em Configurações: troca a cor do app (fundo e botões) na hora.'],
  '1.0.8': ['Botão "Verificar atualizações" em Configurações, pra checar na hora sem esperar.'],
  '1.0.9': ['Log de atualização em arquivo, pra diagnosticar problemas de update mais fácil.'],
  '1.0.10': ['Teste do fluxo de atualização automática, ponta a ponta.'],
  '1.0.11': ['Correção real do download de atualização (uma dependência interna do updater estava na versão errada e travava o download).'],
  '1.0.12': ['Teste do ciclo completo de auto-atualização, dessa vez de ponta a ponta sem instalação manual.'],
  '1.0.13': ['O aviso de atualização agora é um banner no topo, em vez do botão perdido no cabeçalho da sala.'],
  '1.0.14': ['Teste do banner de atualização no topo.'],
  '1.0.15': ['Adicionada uma seção de tema para os daltônicos.'],
  '1.0.16': ['Testando essa delicia de patchnote.'],
  '1.0.17': [
    'Corrigido: o som da tela não chegava pra quem assistia a partir do segundo compartilhamento na mesma sessão do app.',
    'Corrigido: apps que abriam áudio depois de você começar a transmitir (jogo, aba, música) não eram capturados. Agora entram sozinhos.',
  ],
  '1.0.18': [
    'Corrigido: o app ia ficando mais pesado/travado durante compartilhamentos longos — o "Áudio por app" reiniciava a captura de apps toda hora sem necessidade. Agora só reinicia quando o app realmente fecha.',
  ],
  '1.0.19': ['Update de Halloween??'],
  '1.1.0': [
    'Novo: dá pra assistir a tela compartilhada direto numa Discord Activity, sem instalar o app — quem compartilha continua usando o app normal.',
    'Corrigido: a performance de quem está compartilhando caía bastante ao trocar de janela/aba (o Electron limitava a janela em segundo plano).',
    'Servidor de sinalização migrado pra uma infraestrutura própria, mais estável que o antigo.',
  ],
  '1.1.1': [
    'Corrigido: quando duas pessoas compartilhavam a tela ao mesmo tempo uma pra outra, uma das duas via a tela preta ao tentar assistir a outra.',
  ],
  '1.1.2': [
    'Agora dá pra acessar as Configurações e o histórico de Novidades direto da tela inicial, sem precisar entrar numa sala primeiro.',
    'Novo: ao pular versões (abrir o app depois de muito tempo), as novidades de todas as versões que você perdeu aparecem juntas, não só da última.',
  ],
  '1.1.3': [
    'Easter egg de Natal: de vez em quando um personagem espia no canto da tela — clicar nele desbloqueia um tema secreto de Natal nas Configurações.',
  ],
};
