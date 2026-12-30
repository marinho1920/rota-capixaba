const App = (() => {
  const { h, $ } = UI;
  const ABAS = [['contas', 'Contas'], ['alertas', 'Alertas'], ['suporte', 'Suporte'], ['logs', 'Logs']];
  const selos = {};
  let aba = 'contas', relogios = [];

  function barra() {
    $('abas').replaceChildren(...ABAS.map(([k, n]) => h('button', { 'aria-current': k === aba ? 'page' : false, onclick: () => ir(k) }, n, selos[k] ? h('b', {}, String(selos[k])) : null)));
  }
  const falha = e => { if (AdminAuthService.atual()) UI.aviso(e.status === 403 ? 'Permissão negada. Confira as regras publicadas e o papel de admin.' : e.message, true); };
  function ir(k, extra) {
    aba = k; barra(); UI.fechar(); window.scrollTo(0, 0);
    Telas[k].mostrar(extra).catch(falha);
  }

  function login(mensagem) {
    relogios.forEach(clearInterval); relogios = [];
    UI.fechar();
    $('topo').hidden = $('abas').hidden = true;
    const email = h('input', { type: 'email', id: 'email', autocomplete: 'username', autocapitalize: 'off' });
    const senha = h('input', { type: 'password', id: 'senha', autocomplete: 'current-password' });
    const erro = h('div', { class: 'erro', role: 'alert' }, mensagem || '');
    const botao = h('button', { type: 'submit' }, 'Entrar');
    $('tela').replaceChildren(h('form', {
      class: 'login', novalidate: true, onsubmit: async e => {
        e.preventDefault();
        erro.textContent = '';
        if (!email.value.trim() || !senha.value) { erro.textContent = 'Informe e-mail e senha.'; return; }
        botao.disabled = true;
        try { await AdminAuthService.entrar(email.value.trim(), senha.value); senha.value = ''; inicio(); }
        catch (x) { erro.textContent = x.message; }
        botao.disabled = false;
      }
    }, h('h1', {}, 'Rota Capixaba ', h('span', {}, 'Admin')), h('p', { class: 'mut' }, 'Acesso restrito a administradores.'),
      h('label', { for: 'email' }, 'E-mail'), email, h('label', { for: 'senha' }, 'Senha'), senha, erro, botao));
  }

  async function inicio() {
    $('topo').hidden = $('abas').hidden = false;
    aba = 'contas';
    ir('contas');
    Telas.alertas.carregar().catch(falha);
    Telas.suporte.carregar().catch(falha);
    Dados.limparExpirados().catch(falha);
    relogios = [
      setInterval(() => { if (!document.hidden && $('gaveta').hidden) Telas.suporte.carregar().catch(() => {}); }, 30000),
      setInterval(AdminAuthService.conferir, 20000)];
  }

  $('sair').addEventListener('click', () => { AdminAuthService.sair(); });
  AdminAuthService.aoEncerrar(login);
  ['pointerdown', 'keydown'].forEach(e => document.addEventListener(e, AdminAuthService.tocar, { capture: true }));
  document.addEventListener('visibilitychange', AdminAuthService.conferir);
  AdminAuthService.restaurar().then(ok => ok ? inicio() : login());

  return { ir, aba: () => aba, selo: (k, n) => { selos[k] = n; barra(); } };
})();
