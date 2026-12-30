Telas.contas = (() => {
  const { h, $ } = UI;
  let lista = [], filtro = 'todos', busca = '';
  const online = c => Date.now() - c.lastSeenAt < CONFIG.onlineMin * 60e3;
  const FILTROS = {
    todos: () => true, online, offline: c => !online(c), inativos: c => Date.now() - c.lastSeenAt > 30 * 86400e3,
    alerta: c => c.flags > 0, bloqueados: c => c.status !== 'Ativo'
  };
  const NOMES = [['todos', 'Todos'], ['online', 'Online'], ['offline', 'Offline'], ['inativos', 'Inativos (+30d)'], ['alerta', 'Com alerta'], ['bloqueados', 'Bloqueados']];
  const corStatus = s => s === 'Ativo' ? 'ok' : s === 'Suspenso' ? 'atencao' : 'ruim';

  function desenhaLista() {
    const t = busca.trim().toLowerCase();
    const v = lista.filter(c => FILTROS[filtro](c) && (!t || c.uid.toLowerCase().includes(t) || c.empresa.toLowerCase().includes(t)));
    $('lista').replaceChildren(h('p', { class: 'mut' }, v.length + ' de ' + lista.length + ' conta(s)'), ...v.map(c =>
      h('button', { class: 'card', onclick: () => abrir(c.uid) },
        h('div', { class: 'linha' }, h('b', {}, c.empresa), UI.selo(c.status, corStatus(c.status))),
        h('div', { class: 'mut' }, c.email),
        h('div', { class: 'linha' },
          UI.selo(online(c) ? 'Online' : 'Visto ' + UI.ha(c.lastSeenAt), online(c) ? 'info' : ''),
          h('span', { class: 'mut' }, 'v' + c.versao),
          c.flags ? UI.selo(c.flags + ' flag(s)', 'ruim') : h('span', { class: 'mut' }, 'sem flags')))));
  }

  function desenha() {
    $('tela').replaceChildren(
      h('h2', {}, 'Contas'),
      h('input', { type: 'search', placeholder: 'Buscar por UID ou empresa', 'aria-label': 'Buscar', value: busca, oninput: e => { busca = e.target.value; desenhaLista(); } }),
      UI.filtros(NOMES, filtro, k => { filtro = k; desenha(); }),
      h('div', { id: 'lista' }),
      UI.acao('Atualizar', 'sec', carregar));
    desenhaLista();
  }

  async function carregar() { lista = await Dados.contas(); if (App.aba() === 'contas') desenha(); }

  async function abrir(uid) {
    if (!lista.some(c => c.uid === uid)) lista = await Dados.contas();
    const c = lista.find(x => x.uid === uid);
    if (!c) return UI.aviso('Conta não encontrada: ela ainda não abriu a versão nova do jogo.', true);
    const motivo = h('textarea', { id: 'motivo', maxlength: 500, placeholder: 'Obrigatório para suspender, banir e desbloquear' });
    const dias = h('select', { id: 'dias' }, [[1, '1 dia'], [3, '3 dias'], [7, '7 dias'], [30, '30 dias']].map(([v, n]) => h('option', { value: v }, n)));
    dias.value = 3;
    const feito = async texto => { UI.fechar(); UI.aviso(texto); await carregar(); };
    const exige = () => { if (motivo.value.trim().length < 5) { motivo.focus(); throw new Error('Escreva o motivo (mínimo 5 letras).'); } return motivo.value; };
    const bloqueia = (tipo, pergunta, ok) => async () => { exige(); if (confirm(pergunta)) { await Dados.bloquear(uid, tipo, Number(dias.value), motivo.value); await feito(ok); } };
    const par = (t, v) => [h('dt', {}, t), h('dd', {}, v)];
    UI.gaveta(c.empresa, h('div', {},
      h('dl', { class: 'ficha' },
        par('UID', c.uid), par('E-mail', c.email), par('Confirmado', c.verificado ? 'Sim' : 'Não'), par('Status', c.status),
        par('Visto', UI.data(c.lastSeenAt)), par('Versão', c.versao), par('Flags abertas', String(c.flags)),
        c.status !== 'Ativo' ? [par('Motivo', c.bloqueio.motivo), par('Até', c.status === 'Banido' ? 'Permanente' : UI.data(c.bloqueio.ate))] : []),
      h('label', { for: 'motivo' }, 'Motivo / observação'), motivo,
      h('div', { class: 'acoes' },
        !c.verificado && UI.acao('Reenviar confirmação', 'sec', async () => { await Dados.comando(uid, 'verificar', motivo.value || 'Pedido de suporte'); await feito('Será enviado quando o jogador abrir o jogo.'); }),
        UI.acao('Enviar link de nova senha', 'sec', async () => { if (confirm('Enviar o e-mail oficial de redefinição de senha?')) { await Dados.redefinirSenha(uid, motivo.value || 'Pedido de suporte'); await feito('Link enviado.'); } }),
        UI.acao('Forçar resync', 'sec', async () => { await Dados.comando(uid, 'resync', motivo.value || 'Recuperação de save'); await feito('O jogo vai oferecer o save da nuvem ao jogador.'); })),
      h('label', { for: 'dias' }, 'Duração da suspensão'), dias,
      h('div', { class: 'acoes' },
        UI.acao('Suspender', 'risco', bloqueia('suspenso', 'Suspender esta conta?', 'Conta suspensa.')),
        UI.acao('Banir (permanente)', 'risco', bloqueia('banido', 'Banir esta conta permanentemente?', 'Conta banida.')),
        c.status !== 'Ativo' && UI.acao('Desbloquear', '', bloqueia('liberado', 'Desbloquear esta conta?', 'Conta desbloqueada.')))));
  }

  return { mostrar: async () => { desenha(); await carregar(); }, abrir };
})();
