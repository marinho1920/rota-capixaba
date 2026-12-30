// AdminAuthService: login exclusivo de administradores, verificação de papel e expiração de sessão.
const AdminAuthService = (() => {
  const CHAVE = 'rc_admin_sessao'; // sessionStorage: some ao fechar a aba
  const ERROS = {
    INVALID_LOGIN_CREDENTIALS: 'E-mail ou senha incorretos.',
    INVALID_PASSWORD: 'E-mail ou senha incorretos.',
    EMAIL_NOT_FOUND: 'E-mail ou senha incorretos.',
    INVALID_EMAIL: 'Digite um e-mail válido.',
    USER_DISABLED: 'Conta desativada.',
    TOO_MANY_ATTEMPTS_TRY_LATER: 'Muitas tentativas. Aguarde alguns minutos.',
    SEM_PAPEL: 'Acesso negado: esta conta não é de administrador.',
    EXPIRADA: 'Sessão expirada. Entre de novo.'
  };
  const erro = c => Object.assign(new Error(ERROS[c] || 'Não foi possível entrar. Tente de novo.'), { code: c });
  let s = null, aoSair = () => {};
  const guarda = () => { try { s ? sessionStorage.setItem(CHAVE, JSON.stringify(s)) : sessionStorage.removeItem(CHAVE); } catch (e) {} };
  const vencida = () => !s || Date.now() - s.inicio > CONFIG.sessaoMaximaHoras * 3600e3 || Date.now() - s.uso > CONFIG.inatividadeMin * 60e3;
  const claims = t => { try { return JSON.parse(atob(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))); } catch (e) { return {}; } };

  function sair(motivo) {
    const havia = !!s;
    s = null; guarda();
    if (havia) aoSair(motivo ? ERROS[motivo] || motivo : '');
  }
  async function token() {
    if (vencida()) { sair('EXPIRADA'); throw erro('EXPIRADA'); }
    if (Date.now() < s.expira) return s.idToken;
    try {
      const d = await Fb.pede('https://securetoken.googleapis.com/v1/token?key=' + CONFIG.apiKey, {
        method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(s.refreshToken)
      });
      s = { ...s, idToken: d.id_token, refreshToken: d.refresh_token, expira: Date.now() + (d.expires_in - 60) * 1000 };
      guarda();
      return s.idToken;
    } catch (e) { if (e.code !== 'REDE') sair('EXPIRADA'); throw e; }
  }
  Fb.usarToken(token);

  // claim role:"admin" ou documento admins/{uid}; as regras do banco repetem a mesma checagem
  async function ehAdmin() {
    if (claims(s.idToken).role === 'admin') return true;
    try { const d = await Fb.ler('admins/' + s.uid); return !!d && d.ativo === true; }
    catch (e) { if (e.status === 403) return false; throw e; }
  }

  return {
    token,
    atual: () => s && { uid: s.uid, email: s.email },
    aoEncerrar: f => { aoSair = f; },
    sair,
    tocar() { if (!s) return; if (vencida()) return sair('EXPIRADA'); s.uso = Date.now(); guarda(); },
    conferir() { if (s && vencida()) sair('EXPIRADA'); },
    async entrar(email, senha) {
      let d;
      try {
        d = await Fb.pede('https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=' + CONFIG.apiKey, {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: senha, returnSecureToken: true })
        });
      } catch (e) { if (e.code === 'REDE') throw e; throw erro(e.code); }
      s = { uid: d.localId, email: d.email, idToken: d.idToken, refreshToken: d.refreshToken, expira: Date.now() + (d.expiresIn - 60) * 1000, inicio: Date.now(), uso: Date.now() };
      let ok = false;
      try { ok = await ehAdmin(); } catch (e) { s = null; throw e; }
      if (!ok) { s = null; throw erro('SEM_PAPEL'); }
      guarda();
    },
    async restaurar() {
      try { s = JSON.parse(sessionStorage.getItem(CHAVE)); } catch (e) { s = null; }
      if (vencida()) { s = null; guarda(); return false; }
      try { await token(); if (await ehAdmin()) return true; } catch (e) {}
      s = null; guarda(); return false;
    }
  };
})();
