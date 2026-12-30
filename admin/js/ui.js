// Componentes. Texto vindo de jogadores entra sempre como texto, nunca como HTML.
const UI = (() => {
  const $ = id => document.getElementById(id);
  function h(tag, attrs, ...filhos) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === false || v === null || v === undefined) continue;
      if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (k === 'value') e.value = v;
      else e.setAttribute(k, v === true ? '' : v);
    }
    e.append(...filhos.flat().filter(f => f !== null && f !== undefined && f !== false));
    return e;
  }
  let timer;
  function aviso(texto, ruim) {
    clearTimeout(timer);
    $('aviso').replaceChildren(h('span', { class: ruim ? 'ruim' : '' }, texto));
    timer = setTimeout(() => $('aviso').replaceChildren(), 3500);
  }
  let aoFechar = null;
  function fechar() {
    $('gaveta').hidden = true; $('gaveta').replaceChildren();
    const f = aoFechar; aoFechar = null; if (f) f();
  }
  function gaveta(titulo, corpo, quandoFechar) {
    fechar();
    aoFechar = quandoFechar || null;
    $('gaveta').replaceChildren(h('div', { class: 'folha', role: 'dialog', 'aria-modal': 'true', 'aria-label': titulo },
      h('div', { class: 'linha' }, h('h3', {}, titulo), h('button', { class: 'sec', onclick: fechar }, 'Fechar')), corpo));
    $('gaveta').hidden = false;
  }
  // trava o botão enquanto a ação roda e mostra o erro, se houver
  const acao = (rotulo, classe, fn) => h('button', {
    class: classe, onclick: async ev => {
      const b = ev.currentTarget; b.disabled = true;
      try { await fn(); } catch (e) { aviso(e.status === 403 ? 'Permissão negada pelas regras do banco.' : e.message, true); }
      b.disabled = false;
    }
  }, rotulo);
  const filtros = (opcoes, atual, escolher) => h('div', { class: 'filtros' }, opcoes.map(([k, n]) =>
    h('button', { class: k === atual ? '' : 'sec', 'aria-pressed': String(k === atual), onclick: () => escolher(k) }, n)));
  const selo = (texto, tipo) => h('span', { class: 'selo ' + (tipo || '') }, texto);
  const data = t => t ? new Date(t).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—';
  function ha(t) {
    const m = Math.max(0, (Date.now() - t) / 60000);
    return m < 1 ? 'agora' : m < 60 ? 'há ' + Math.floor(m) + ' min' : m < 1440 ? 'há ' + Math.floor(m / 60) + ' h' : 'há ' + Math.floor(m / 1440) + ' d';
  }
  return { $, h, aviso, gaveta, fechar, acao, filtros, selo, data, ha };
})();
const Telas = {};
