Telas.logs = (() => {
  const { h, $ } = UI;
  let lista = [], texto = '', tipo = 'todos';
  const GRUPOS = { todos: () => true, bloqueios: l => /suspender|banir|desbloquear/.test(l.acao), acesso: l => /senha|confirmacao|resync/.test(l.acao), suporte: l => /ticket/.test(l.acao), alertas: l => /alerta|versao/.test(l.acao) };
  const filtrados = () => lista.filter(l => GRUPOS[tipo](l) && (!texto || [l.acao, l.alvo, l.motivo, l.adminId].join(' ').toLowerCase().includes(texto.toLowerCase())));

  // evita que o Excel interprete um texto como fórmula
  const celula = v => '"' + String(v).replace(/^([=+\-@\t\r])/, "'$1").replace(/"/g, '""') + '"';
  const csv = linhas => ['quando;adminId;acao;targetUid;motivo', ...linhas.map(l => [new Date(l.em).toISOString(), l.adminId, l.acao, l.alvo, l.motivo].map(celula).join(';'))].join('\r\n');
  function baixar(nome, conteudo, mime) {
    const url = URL.createObjectURL(new Blob([conteudo], { type: mime }));
    const a = h('a', { href: url, download: nome });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function itens() {
    const v = filtrados();
    $('lista').replaceChildren(h('p', { class: 'mut' }, v.length + ' registro(s)'), ...v.map(l => h('div', { class: 'card' },
      h('div', { class: 'linha' }, h('b', {}, l.acao), h('span', { class: 'mut' }, UI.data(l.em))),
      h('div', {}, l.motivo),
      h('div', { class: 'mut' }, 'Alvo: ' + l.alvo),
      h('div', { class: 'mut' }, 'Admin: ' + l.adminId))));
  }
  function desenha() {
    const hoje = new Date().toISOString().slice(0, 10);
    $('tela').replaceChildren(
      h('h2', {}, 'Logs ', h('span', {}, 'de auditoria')),
      h('input', { type: 'search', placeholder: 'Filtrar por UID, admin ou motivo', 'aria-label': 'Filtrar', value: texto, oninput: e => { texto = e.target.value; itens(); } }),
      UI.filtros([['todos', 'Todos'], ['bloqueios', 'Bloqueios'], ['acesso', 'Acesso'], ['suporte', 'Suporte'], ['alertas', 'Alertas']], tipo, k => { tipo = k; desenha(); }),
      h('div', { class: 'acoes' },
        h('button', { class: 'sec', onclick: () => baixar('logs-' + hoje + '.csv', '\ufeff' + csv(filtrados()), 'text/csv;charset=utf-8') }, 'Exportar CSV'),
        h('button', { class: 'sec', onclick: () => baixar('logs-' + hoje + '.json', JSON.stringify(filtrados(), null, 2), 'application/json') }, 'Exportar JSON')),
      h('div', { id: 'lista' }));
    itens();
  }
  return { mostrar: async () => { desenha(); lista = await Dados.logs(); if (App.aba() === 'logs') desenha(); }, csv };
})();
