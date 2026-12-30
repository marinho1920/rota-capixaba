// Detecção de anomalias: funções puras, usadas pelo painel (botão "Analisar saves") e pela Cloud Function opcional.
// PRECOS e CLASSES espelham a lista V do jogo (r = terra, m = mar, a = ar). Atualize ao adicionar veículos.
(function (raiz) {
  const PRECOS = [17300,23000,46000,63300,86300,109300,132300,161000,195500,230000,276000,322000,379500,425500,483000,529000,575000,621000,690000,828000,19600,20700,22400,25300,63300,71300,80500,103500,36800,43700,55200,143800,172500,218500,241500,74800,86300,126500,143800,155300,264500,345000,460000,644000,667000,6500,7500,11000,18000,24000,28000,20000,55000,3000000,6000000,12000000,6000000,14000000,30000000];
  const CLASSES = "rrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrmmmaaa";
  const LIMITES = {
    porEntrega: { r: 900000, m: 4000000, a: 8000000 }, // caixa máximo plausível por entrega
    porHora: { r: 500000, m: 5000000, a: 5000000 },    // operação offline e bônus
    folga: 100000,
    xpPorEntrega: 1000,
    relogioMedio: 10 * 60e3,
    relogioAlto: 24 * 3600e3
  };
  const brl = v => (v < 0 ? '-' : '') + 'R$ ' + Math.abs(Math.round(v)).toLocaleString('pt-BR');
  const numero = v => typeof v === 'number' && Number.isFinite(v);
  const alerta = (tipo, severidade, titulo, detalhe) => ({ tipo, severidade, titulo, detalhe });

  function lerSave(texto) {
    let s;
    try { s = JSON.parse(texto); } catch (e) { return { erro: 'JSON inválido' }; }
    if (!s || typeof s !== 'object') return { erro: 'conteúdo vazio' };
    for (const k of ['money', 'xp', 'done']) if (!numero(s[k])) return { erro: 'campo "' + k + '" ausente ou não numérico' };
    if (s.xp < 0 || s.done < 0) return { erro: 'XP ou entregas negativos' };
    if (!Array.isArray(s.fleet) || !s.fleet.length) return { erro: 'frota vazia ou ausente' };
    if (!s.fleet.every(f => f && Number.isInteger(f.t) && f.t >= 0 && f.t < PRECOS.length)) return { erro: 'veículo inexistente na frota' };
    return { save: s };
  }

  const classeDe = s => s.fleet.some(f => CLASSES[f.t] === 'a') ? 'a' : s.fleet.some(f => CLASSES[f.t] === 'm') ? 'm' : 'r';
  const valorFrota = s => s.fleet.reduce((t, f) => t + PRECOS[f.t], 0);
  const resumir = (s, em) => ({ money: s.money, xp: s.xp, done: s.done, classe: classeDe(s), frota: valorFrota(s), em });

  // texto: save da nuvem; anterior: resumo da última análise; emServidor: hora do servidor em que o save foi gravado
  function analisarSave(texto, anterior, emServidor) {
    const { save, erro } = lerSave(texto);
    if (erro) return { alertas: [alerta('schema', 'alta', 'Save com formato inválido', erro)], resumo: null };
    const resumo = resumir(save, emServidor), alertas = [];
    const classe = resumo.classe, teto = LIMITES.porEntrega[classe];
    const zerou = anterior && resumo.done < anterior.done; // empresa recomeçada ou save antigo restaurado
    if (anterior && !zerou) {
      const horas = Math.max(0, (emServidor - anterior.em) / 3600e3), entregas = resumo.done - anterior.done;
      const venda = Math.max(0, anterior.frota - resumo.frota) * 0.6;
      const limite = LIMITES.folga + entregas * teto + horas * LIMITES.porHora[classe] + venda;
      const ganho = resumo.money - anterior.money;
      if (ganho > limite) alertas.push(alerta('salto-caixa', ganho > limite * 5 ? 'alta' : 'media', 'Salto atípico de caixa',
        'Ganhou ' + brl(ganho) + ' com ' + entregas + ' entrega(s) em ' + horas.toFixed(1) + ' h. Limite estimado: ' + brl(limite) + '.'));
      const xp = resumo.xp - anterior.xp, limiteXp = (entregas + 1) * LIMITES.xpPorEntrega;
      if (xp > limiteXp) alertas.push(alerta('salto-xp', xp > limiteXp * 5 ? 'alta' : 'media', 'Salto atípico de XP',
        '+' + xp + ' XP com ' + entregas + ' entrega(s). Limite estimado: ' + limiteXp + '.'));
    } else {
      const limite = LIMITES.folga + resumo.done * teto;
      if (resumo.money > limite) alertas.push(alerta('salto-caixa', resumo.money > limite * 5 ? 'alta' : 'media', 'Caixa incompatível com o histórico',
        'Caixa de ' + brl(resumo.money) + ' com ' + resumo.done + ' entrega(s).'));
      const limiteXp = (resumo.done + 1) * LIMITES.xpPorEntrega;
      if (resumo.xp > limiteXp) alertas.push(alerta('salto-xp', resumo.xp > limiteXp * 5 ? 'alta' : 'media', 'XP incompatível com o histórico',
        resumo.xp + ' XP com ' + resumo.done + ' entrega(s).'));
    }
    return { alertas, resumo };
  }

  // perfil: documento players/{uid}; relógio do aparelho comparado com a hora do servidor
  function analisarPerfil(perfil, versaoMinima) {
    const alertas = [];
    if (numero(perfil.relogio) && numero(perfil.lastSeenAt)) {
      const desvio = Math.abs(perfil.relogio - perfil.lastSeenAt);
      if (desvio > LIMITES.relogioMedio) alertas.push(alerta('relogio', desvio > LIMITES.relogioAlto ? 'alta' : 'media', 'Relógio do aparelho divergente',
        'Diferença de ' + (desvio < 3600e3 ? Math.round(desvio / 60e3) + ' min' : (desvio / 3600e3).toFixed(1) + ' h') + ' para o servidor.'));
    }
    const v = Number(perfil.versao);
    if (versaoMinima && perfil.versao !== 'web' && !(v >= versaoMinima)) alertas.push(alerta('versao', 'baixa', 'Versão incompatível',
      'Usa a versão ' + perfil.versao + '; mínima aceita: ' + versaoMinima + '.'));
    return alertas;
  }

  const api = { analisarSave, analisarPerfil, LIMITES };
  if (typeof module === 'object' && module.exports) module.exports = api; else raiz.Anomalias = api;
})(this);
