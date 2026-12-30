// Contratos de dados e operações. Toda ação sensível grava o log no mesmo commit.
const Dados = (() => {
  const admin = () => AdminAuthService.atual().uid;
  function log(acao, alvo, motivo) {
    const id = Fb.novoId();
    return { id, escrita: { caminho: 'logs/' + id, novo: true, agora: ['em'], dados: { adminId: admin(), acao, alvo, motivo: String(motivo || '').slice(0, 500) } } };
  }
  const toleraNegado = p => p.catch(e => { if (e.status === 404) return null; throw e; });

  function status(b) {
    if (b && b.tipo === 'banido') return 'Banido';
    if (b && b.tipo === 'suspenso' && b.ate > Date.now()) return 'Suspenso';
    return 'Ativo';
  }

  async function contas() {
    const [players, bloqueios, alertas] = await Promise.all([Fb.listar('players'), Fb.listar('bloqueios'), Fb.listar('alertas')]);
    const bloq = Object.fromEntries(bloqueios.map(b => [b.id, b]));
    const flags = {};
    for (const a of alertas) if (a.status === 'aberto') flags[a.uid] = (flags[a.uid] || 0) + 1;
    return players.map(p => ({
      uid: p.id, empresa: p.empresa || '(sem nome)', email: p.emailMascarado, versao: p.versao, verificado: p.verificado,
      lastSeenAt: p.lastSeenAt, relogio: p.relogio, status: status(bloq[p.id]), bloqueio: bloq[p.id], flags: flags[p.id] || 0
    })).sort((a, b) => b.lastSeenAt - a.lastSeenAt);
  }

  // O e-mail completo é lido só no instante do envio e nunca é exibido nem guardado.
  async function redefinirSenha(uid, motivo) {
    const contato = await toleraNegado(Fb.ler('contatos/' + uid));
    if (!contato) throw new Error('Esta conta ainda não sincronizou o contato.');
    await Fb.gravar([log('redefinir-senha', uid, motivo).escrita]);
    await Fb.pede('https://identitytoolkit.googleapis.com/v1/accounts:sendOobCode?key=' + CONFIG.apiKey, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Firebase-Locale': 'pt-BR' },
      body: JSON.stringify({ requestType: 'PASSWORD_RESET', email: contato.email })
    });
  }

  // comando executado pelo jogo do próprio jogador na próxima vez que ele abrir
  async function comando(uid, tipo, motivo) {
    const l = log(tipo === 'resync' ? 'forcar-resync' : 'reenviar-confirmacao', uid, motivo);
    await Fb.gravar([
      { caminho: 'comandos/' + uid, parcial: true, dados: { [tipo]: Date.now(), adminId: admin(), logId: l.id } },
      l.escrita
    ]);
  }

  async function bloquear(uid, tipo, dias, motivo) {
    if (String(motivo).trim().length < 5) throw new Error('Escreva o motivo (mínimo 5 letras).');
    const l = log({ suspenso: 'suspender', banido: 'banir', liberado: 'desbloquear' }[tipo], uid, motivo);
    const ate = tipo === 'suspenso' ? new Date(Date.now() + dias * 86400e3) : null;
    await Fb.gravar([
      { caminho: 'bloqueios/' + uid, agora: ['em'], dados: { tipo, ate, motivo: motivo.trim().slice(0, 500), adminId: admin(), logId: l.id } },
      l.escrita
    ]);
  }

  async function resolverAlerta(a, observacao) {
    if (String(observacao).trim().length < 5) throw new Error('Escreva a observação (mínimo 5 letras).');
    const l = log('resolver-alerta:' + a.tipo, a.uid, observacao);
    await Fb.gravar([
      { caminho: 'alertas/' + a.id, parcial: true, agora: ['resolvidoEm'], dados: { status: 'resolvido', observacao: observacao.trim().slice(0, 500), resolvidoPor: admin(), logId: l.id } },
      l.escrita
    ]);
  }

  // varre saves e perfis, cria alertas novos e guarda o resumo para a próxima comparação
  async function analisar() {
    const [saves, players, analises, alertas, config] = await Promise.all([
      Fb.listar('saves'), Fb.listar('players'), Fb.listar('analises'), Fb.listar('alertas'), Fb.ler('config/app')]);
    const porId = l => Object.fromEntries(l.map(x => [x.id, x]));
    const antes = porId(analises), perfil = porId(players), existe = new Set(alertas.map(a => a.id));
    const escritas = [];
    let novos = 0;
    const cria = (uid, a, chave) => {
      const id = uid + '_' + a.tipo + '_' + chave;
      if (existe.has(id)) return;
      existe.add(id); novos++;
      escritas.push({ caminho: 'alertas/' + id, novo: true, agora: ['em'], dados: { ...a, uid, empresa: (perfil[uid] && perfil[uid].empresa) || '', status: 'aberto' } });
    };
    for (const s of saves) {
      if (antes[s.id] && antes[s.id].em === s.atualizado) continue; // sem mudança
      const r = Anomalias.analisarSave(s.dados, antes[s.id], s.atualizado);
      r.alertas.forEach(a => cria(s.id, a, s.atualizado));
      if (r.resumo) escritas.push({ caminho: 'analises/' + s.id, dados: r.resumo });
    }
    const dia = new Date().toISOString().slice(0, 10);
    for (const p of players) Anomalias.analisarPerfil(p, config && config.versaoMinima).forEach(a => cria(p.id, a, a.tipo === 'versao' ? p.versao : dia));
    for (let i = 0; i < escritas.length; i += 400) await Fb.gravar(escritas.slice(i, i + 400));
    return { saves: saves.length, novos };
  }

  const tickets = async () => (await Fb.listar('tickets', { ordem: 'atualizadoEm desc' }));
  const mensagens = async id => Fb.listar('tickets/' + id + '/msgs', { ordem: 'em' });

  async function responder(t, texto) {
    await Fb.gravar([
      { caminho: 'tickets/' + t.id + '/msgs/' + Fb.novoId(), novo: true, agora: ['em'], dados: { de: 'admin', texto: texto.slice(0, 1000) } },
      { caminho: 'tickets/' + t.id, parcial: true, agora: ['atualizadoEm', 'lidoAdmin'], dados: { status: 'andamento', digitandoAdmin: 0 } }
    ]);
  }
  const marcarTicket = (id, dados, agora) => Fb.gravar([{ caminho: 'tickets/' + id, parcial: true, agora, dados }]);

  async function encerrar(t, motivo) {
    const l = log('encerrar-ticket', t.uid, motivo || 'Atendimento concluído');
    await Fb.gravar([
      { caminho: 'tickets/' + t.id, parcial: true, agora: ['atualizadoEm', 'encerradoEm'], dados: { status: 'encerrado', expiraEm: new Date(Date.now() + CONFIG.diasRetencao * 86400e3), logId: l.id } },
      l.escrita
    ]);
  }

  // apaga as mensagens de tickets encerrados cujo prazo de retenção acabou
  async function limparExpirados() {
    let apagadas = 0;
    for (const t of await tickets()) {
      if (t.status !== 'encerrado' || t.mensagensApagadas || !(t.expiraEm < Date.now())) continue;
      const msgs = await mensagens(t.id);
      for (let i = 0; i < msgs.length; i += 400) await Fb.gravar(msgs.slice(i, i + 400).map(m => ({ apagar: true, caminho: 'tickets/' + t.id + '/msgs/' + m.id })));
      await marcarTicket(t.id, { mensagensApagadas: true });
      apagadas += msgs.length;
    }
    return apagadas;
  }

  return {
    contas, redefinirSenha, comando, bloquear, resolverAlerta, analisar, tickets, mensagens, responder, marcarTicket, encerrar, limparExpirados,
    alertas: () => Fb.listar('alertas', { ordem: 'em desc' }),
    logs: () => Fb.listar('logs', { ordem: 'em desc', maximo: 900 }),
    config: () => Fb.ler('config/app'),
    salvarVersaoMinima: async v => {
      await Fb.gravar([{ caminho: 'config/app', dados: { versaoMinima: v } }, log('versao-minima', 'config', 'Versão mínima: ' + v).escrita]);
    }
  };
})();
