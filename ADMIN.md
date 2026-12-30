# Rota Capixaba Admin

Painel web (celular e computador) para suporte, moderação e anti-burla. Fica em `/admin/`:
`https://marinho1920.github.io/rota-capixaba/admin/`. No celular, use "Adicionar à tela inicial" no navegador.

## Ativar (plano grátis)

1. **Publicar as regras**: Firebase -> Firestore -> Regras -> colar `firestore.rules` inteiro -> Publicar.
2. **Criar a conta de administrador**: Authentication -> Usuários -> Adicionar usuário. Use um e-mail só para isso e uma senha forte e única.
3. **Dar o papel de admin**: copie o UID dessa conta. Em Firestore -> Iniciar coleção `admins` -> ID do documento = UID -> campo `ativo` (booleano) = `true`.
4. Abrir o painel e entrar.

Para tirar o acesso de alguém: `ativo` = `false`.

## Pastas

```
admin/
  index.html        página única, com Content-Security-Policy
  admin.css         tema Marinho, safe-areas, navegação inferior
  js/config.js      projeto Firebase, tempos de sessão, retenção
  js/firebase.js    REST do Firestore e conversão de tipos
  js/auth.js        AdminAuthService: login, papel, expiração
  js/dados.js       contratos de dados e ações (ação + log no mesmo commit)
  js/anomalias.js   detecção (funções puras, usada no painel e nas Functions)
  js/ui.js          componentes (texto de jogador nunca vira HTML)
  js/contas.js  alertas.js  suporte.js  logs.js  app.js
functions/          opcional (plano Blaze)
firestore.rules     regras de acesso
firebase.json       para publicar pela linha de comando
```

## Dados

| Coleção | Campos | Jogador | Admin |
|---|---|---|---|
| `admins/{uid}` | ativo | lê o próprio | lê o próprio; escrita só pelo console |
| `players/{uid}` | empresa, emailMascarado, versao, verificado, relogio, lastSeenAt | grava o próprio | lê e lista |
| `contatos/{uid}` | email | grava o próprio | lê um por vez (link de senha) |
| `saves/{uid}` | dados (texto) | lê e grava, se não bloqueado | lê |
| `bloqueios/{uid}` | tipo (suspenso, banido, liberado), ate, motivo, adminId, em, logId | lê o próprio | grava, com log |
| `comandos/{uid}` | resync, verificar, adminId, logId | lê o próprio | grava, com log |
| `alertas/{id}` | uid, empresa, tipo, severidade, titulo, detalhe, status, em, observacao, resolvidoPor, resolvidoEm, logId | sem acesso | cria e resolve (com log) |
| `analises/{uid}` | money, xp, done, classe, frota, em | sem acesso | lê e grava |
| `tickets/{id}` | uid, empresa, assunto, status, criadoEm, atualizadoEm, lidoJogador, lidoAdmin, digitandoJogador, digitandoAdmin, encerradoEm, expiraEm, mensagensApagadas, logId | os próprios | todos |
| `tickets/{id}/msgs/{id}` | de, texto, em | os próprios, se aberto | responde; apaga só após expirar |
| `logs/{id}` | adminId, acao, alvo, motivo, em | sem acesso | cria e lê; ninguém altera |
| `config/app` | versaoMinima | lê | grava |

## Como funciona no plano grátis

- **Anomalias**: não há servidor olhando o tempo todo. Toque em **Analisar saves agora** na aba Alertas.
- **Reenviar confirmação** e **resync**: o pedido fica gravado e o jogo executa quando o jogador abrir.
- **Bloqueio**: para o save na nuvem. O jogo offline no aparelho continua abrindo.
- **Retenção**: mensagens de tickets encerrados há mais de 30 dias são apagadas quando um admin abre o painel.
- **Presença**: "Online" = sinal nos últimos 5 minutos.

## Limites que vale saber

- Os limites de caixa e XP em `anomalias.js` são estimativas. Alerta é motivo para olhar, não prova.
- O save é calculado no aparelho, então um jogador pode editá-lo dentro dos limites sem ser detectado. Antes de vender moedas, o saldo precisa ser controlado no servidor.
- O dono do projeto Firebase vê e pode apagar tudo pelo console, inclusive os logs. "Imutável" vale para o painel e o app.
- O e-mail completo nunca aparece no painel, mas fica acessível a um admin no banco.
- Quem for banido pode criar outra conta.
- Só aparecem em Contas os jogadores que entraram com a versão que tem o suporte.
- A cota grátis do Firestore é diária. Com muitos jogadores ao mesmo tempo, acompanhe em Firebase -> Uso.

## Checklist antes de publicar

- [ ] Regras novas publicadas
- [ ] Testar no Simulador de Regras: jogador lendo `alertas/x`, `logs/x` e `players/outroUid` deve dar **negado**
- [ ] Conta comum no painel mostra "Acesso negado"
- [ ] Documento `admins/{uid}` criado só para quem precisa
- [ ] Senha do admin forte, diferente de todas as outras
- [ ] Verificação em duas etapas ligada na conta Google dona do Firebase
- [ ] Nenhuma chave de serviço no repositório
- [ ] Teste completo com uma conta de jogador: ticket, resposta, suspender, desbloquear

## Opcional (plano Blaze)

`firebase deploy --only functions,firestore:rules` liga a análise automática de saves, o bloqueio do login de banidos e a limpeza diária.
