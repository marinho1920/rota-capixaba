Telas.alertas = (() => {
  const { h, $ } = UI;
  let lista = [], filtro = 'abertos', minima = '';
  const FILTROS = {
    abertos: a => a.status === 'aberto', alta: a => a.status === 'aberto' && a.severidade === 'alta',
    media: a => a.status === 'aberto' && a.severidade === 'media', baixa: a => a.status === 'aberto' && a.severidade === 'baixa',
    resolvidos: a => a.status === 'resolvido'
  };
  const PESO = { alta: 0, media: 1, baixa: 2 };
  const NOME = { alta: 'Alta', media: 'Média', baixa: 'Baixa' };
  const COR = { alta: 'ruim', media: 'atencao', baixa: 'info' };

  function desenha() {
    const v = lista.filter(FILTROS[filtro]).sort((a, b) => PESO[a.severidade] - PESO[b.severidade] || b.em - a.em);
    const min = h('input', { type: 'number', inputmode: 'numeric', min: 0, id: 'minima', value: minima, placeholder: 'ex.: 22' });
    $('tela').replaceChildren(
      h('h2', {}, 'Alertas'),
      UI.acao('Analisar saves agora', '', async () => { const r = await Dados.analisar(); UI.aviso(r.saves + ' save(s) lidos, ' + r.novos + ' alerta(s) novo(s).'); await carregar(); }),
      UI.filtros([['abertos', 'Abertos'], ['alta', 'Alta'], ['media', 'Média'], ['baixa', 'Baixa'], ['resolvidos', 'Resolvidos']], filtro, k => { filtro = k; desenha(); }),
      ...v.map(a => h('button', { class: 'card', onclick: () => detalhe(a) },
        h('div', { class: 'linha' }, h('b', {}, a.titulo), UI.selo(NOME[a.severidade], COR[a.severidade])),
        h('div', { class: 'mut' }, (a.empresa || a.uid) + ' · ' + UI.data(a.em)),
        h('div', {}, a.detalhe))),
      v.length ? '' : h('p', { class: 'mut' }, 'Nenhum alerta neste filtro.'),
      h('label', { for: 'minima' }, 'Versão mínima aceita do jogo'),
      h('div', { class: 'enviar' }, min, UI.acao('Salvar', 'sec', async () => {
        const n = parseInt(min.value, 10);
        if (!(n >= 0)) throw new Error('Digite o número da versão.');
        await Dados.salvarVersaoMinima(n); minima = String(n); UI.aviso('Versão mínima salva.');
      })));
  }

  function detalhe(a) {
    const obs = h('textarea', { id: 'obs', maxlength: 500, placeholder: 'O que foi verificado' });
    UI.gaveta(a.titulo, h('div', {},
      h('p', {}, a.detalhe),
      h('p', { class: 'mut' }, (a.empresa || '') + ' · ' + a.uid + ' · ' + UI.data(a.em)),
      h('div', { class: 'acoes' },
        UI.acao('Abrir conta', 'sec', async () => { await Telas.contas.abrir(a.uid); }),
        UI.acao('Ver tickets', 'sec', async () => { UI.fechar(); App.ir('suporte', a.uid); })),
      a.status === 'aberto'
        ? h('div', {}, h('label', { for: 'obs' }, 'Observação da resolução'), obs, h('div', { class: 'acoes' },
          UI.acao('Marcar como resolvido', '', async () => { await Dados.resolverAlerta(a, obs.value); UI.fechar(); UI.aviso('Alerta resolvido.'); await carregar(); })))
        : h('p', { class: 'mut' }, 'Resolvido em ' + UI.data(a.resolvidoEm) + ': ' + a.observacao)));
  }

  async function carregar() {
    const [l, c] = await Promise.all([Dados.alertas(), Dados.config()]);
    lista = l; minima = c && c.versaoMinima !== undefined ? String(c.versaoMinima) : '';
    App.selo('alertas', lista.filter(FILTROS.abertos).length);
    if (App.aba() === 'alertas') desenha();
  }
  return { mostrar: async () => { desenha(); await carregar(); }, carregar };
})();
