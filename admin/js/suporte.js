Telas.suporte = (() => {
  const { h, $ } = UI;
  let lista = [], filtro = 'aberto', uid = '', relogio = null;
  const NOME = { aberto: 'Aberto', andamento: 'Em andamento', encerrado: 'Encerrado' };
  const COR = { aberto: 'atencao', andamento: 'info', encerrado: '' };
  const RAPIDAS = [
    ['Confirmar conta', 'Olá! Para liberar sua conta, abra o link de confirmação que enviamos no seu e-mail (veja também o spam). Depois toque em "Já confirmei" em Configurações → Seus dados.'],
    ['Recuperar save', 'Para recuperar o progresso: entre com a mesma conta, abra Configurações → Seus dados e toque em "Sincronizar agora". Se aparecer a escolha, toque em "Usar save da nuvem".'],
    ['Pedir evidência', 'Pode enviar mais detalhes? Informe o que aconteceu, o horário aproximado e o nome da empresa. Não envie senha nem documentos.'],
    ['Encerrando', 'Vou encerrar este atendimento. Se precisar, é só abrir um novo ticket. Boas entregas!']];
  const novaDoJogador = t => t.status !== 'encerrado' && t.atualizadoEm > (t.lidoAdmin || 0) + 1000;

  function desenha() {
    const v = lista.filter(t => (filtro === 'todos' || t.status === filtro) && (!uid || t.uid === uid));
    $('tela').replaceChildren(
      h('h2', {}, 'Suporte'),
      UI.filtros([['aberto', 'Abertos'], ['andamento', 'Em andamento'], ['encerrado', 'Encerrados'], ['todos', 'Todos']], filtro, k => { filtro = k; desenha(); }),
      uid ? h('button', { class: 'sec', onclick: () => { uid = ''; desenha(); } }, 'Só desta conta ✕') : '',
      ...v.map(t => h('button', { class: 'card', onclick: () => abrir(t) },
        h('div', { class: 'linha' }, h('b', {}, t.assunto), UI.selo(NOME[t.status], COR[t.status])),
        h('div', { class: 'mut' }, (t.empresa || t.uid) + ' · ' + UI.data(t.atualizadoEm)),
        novaDoJogador(t) ? UI.selo('Não lido', 'ruim') : null)),
      v.length ? '' : h('p', { class: 'mut' }, 'Nenhum ticket neste filtro.'),
      UI.acao('Atualizar', 'sec', carregar));
  }

  function abrir(t) {
    const conversa = h('div', { class: 'conversa', 'aria-live': 'polite' });
    const estado = h('div', { class: 'mut' });
    const texto = h('textarea', { maxlength: 1000, placeholder: 'Escreva a resposta', 'aria-label': 'Resposta' });
    let versao = null, msgs = [], digitando = 0;
    async function atualiza() {
      if (document.hidden) return;
      Object.assign(t, await Fb.ler('tickets/' + t.id));
      const atual = t.atualizadoEm + ':' + t.mensagensApagadas;
      if (atual !== versao) {
        msgs = await Dados.mensagens(t.id);
        versao = atual;
        conversa.replaceChildren(...msgs.map(m => h('div', { class: 'msg' + (m.de === 'admin' ? ' minha' : '') }, m.texto,
          h('small', {}, UI.data(m.em)))));
        if (!msgs.length) conversa.replaceChildren(h('p', { class: 'mut' }, t.mensagensApagadas ? 'Mensagens apagadas pela política de retenção.' : 'Sem mensagens.'));
        conversa.scrollTop = conversa.scrollHeight;
        const ultima = msgs[msgs.length - 1];
        if (ultima && ultima.de === 'jogador' && t.status !== 'encerrado') await Dados.marcarTicket(t.id, {}, ['lidoAdmin']);
      }
      const ultima = msgs[msgs.length - 1];
      estado.textContent = t.status === 'encerrado' ? 'Encerrado. Mensagens serão apagadas em ' + UI.data(t.expiraEm) + '.'
        : Date.now() - (t.digitandoJogador || 0) < 8000 ? 'Jogador digitando…'
        : ultima && ultima.de === 'admin' ? (t.lidoJogador >= ultima.em ? 'Lida pelo jogador' : 'Enviada, ainda não lida') : '';
    }
    texto.addEventListener('input', () => {
      if (Date.now() - digitando < 5000) return;
      digitando = Date.now();
      Dados.marcarTicket(t.id, {}, ['digitandoAdmin']).catch(() => {});
    });
    const fechado = t.status === 'encerrado';
    UI.gaveta(t.assunto, h('div', {},
      h('p', { class: 'mut' }, (t.empresa || '') + ' · ' + t.uid),
      h('button', { class: 'sec', onclick: () => Telas.contas.abrir(t.uid).catch(e => UI.aviso(e.message, true)) }, 'Abrir conta'),
      conversa, estado,
      fechado ? '' : h('div', {},
        h('div', { class: 'filtros' }, RAPIDAS.map(([n, m]) => h('button', { class: 'sec', onclick: () => { texto.value = m; texto.focus(); } }, n))),
        h('div', { class: 'enviar' }, texto, UI.acao('Enviar', '', async () => {
          const m = texto.value.trim(); if (!m) return;
          await Dados.responder(t, m); texto.value = ''; await atualiza();
        })),
        h('div', { class: 'acoes' }, UI.acao('Encerrar ticket', 'risco', async () => {
          if (!confirm('Encerrar o ticket? As mensagens serão apagadas após ' + CONFIG.diasRetencao + ' dias.')) return;
          await Dados.encerrar(t); UI.fechar(); UI.aviso('Ticket encerrado.'); await carregar();
        })))), () => { clearInterval(relogio); relogio = null; });
    const seguro = () => atualiza().catch(e => { estado.textContent = e.message; });
    seguro();
    relogio = setInterval(seguro, 4000);
  }

  async function carregar() {
    lista = await Dados.tickets();
    App.selo('suporte', lista.filter(novaDoJogador).length);
    if (App.aba() === 'suporte') desenha();
  }
  return { mostrar: async alvo => { uid = alvo || ''; if (uid) filtro = 'todos'; desenha(); await carregar(); }, carregar };
})();
