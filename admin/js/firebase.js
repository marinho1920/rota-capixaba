// Acesso REST ao Firebase (Auth e Firestore), sem SDK.
const Fb = (() => {
  const RAIZ = 'projects/' + CONFIG.projectId + '/databases/(default)/documents';
  const API = 'https://firestore.googleapis.com/v1/' + RAIZ;
  let tokenDe = async () => { throw new Error('Sem sessão.'); };

  async function pede(url, op) {
    const corta = new AbortController(), t = setTimeout(() => corta.abort(), 15000);
    let r, d;
    try { r = await fetch(url, { ...op, signal: corta.signal }); d = await r.json().catch(() => ({})); }
    catch (e) { throw Object.assign(new Error('Sem conexão com o servidor.'), { code: 'REDE' }); }
    finally { clearTimeout(t); }
    if (!r.ok) {
      const e = (Array.isArray(d) ? d[0] && d[0].error : d.error) || {};
      throw Object.assign(new Error(e.message || 'Erro ' + r.status), { code: String(e.message || '').split(/[ :]/)[0], status: r.status });
    }
    return d;
  }

  // conversão entre objetos comuns e valores tipados do Firestore (datas viram milissegundos)
  const enc = v => v === null ? { nullValue: null }
    : v instanceof Date ? { timestampValue: v.toISOString() }
    : typeof v === 'boolean' ? { booleanValue: v }
    : Number.isInteger(v) ? { integerValue: String(v) }
    : typeof v === 'number' ? { doubleValue: v }
    : typeof v === 'string' ? { stringValue: v }
    : { mapValue: { fields: campos(v) } };
  const campos = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, enc(v)]));
  const dec = v => 'stringValue' in v ? v.stringValue
    : 'integerValue' in v ? Number(v.integerValue)
    : 'doubleValue' in v ? v.doubleValue
    : 'booleanValue' in v ? v.booleanValue
    : 'timestampValue' in v ? Date.parse(v.timestampValue)
    : 'mapValue' in v ? objeto(v.mapValue.fields)
    : null;
  const objeto = f => Object.fromEntries(Object.entries(f || {}).map(([k, v]) => [k, dec(v)]));
  const doc = d => ({ ...objeto(d.fields), id: d.name.split('/').pop(), atualizado: Date.parse(d.updateTime) });

  const cabecalho = async () => ({ Authorization: 'Bearer ' + await tokenDe(), 'Content-Type': 'application/json' });

  return {
    pede,
    usarToken: f => { tokenDe = f; },
    async ler(caminho) {
      try { return doc(await pede(API + '/' + caminho, { headers: await cabecalho() })); }
      catch (e) { if (e.status === 404) return null; throw e; }
    },
    // segue as páginas até o máximo (cada documento lido conta na cota do Firestore)
    async listar(colecao, { ordem, maximo = 3000 } = {}) {
      const todos = [];
      let pagina = '';
      do {
        const q = '?pageSize=300' + (ordem ? '&orderBy=' + encodeURIComponent(ordem) : '') + (pagina ? '&pageToken=' + encodeURIComponent(pagina) : '');
        const d = await pede(API + '/' + colecao + q, { headers: await cabecalho() });
        todos.push(...(d.documents || []).map(doc));
        pagina = d.nextPageToken || '';
      } while (pagina && todos.length < maximo);
      return todos;
    },
    // escritas = [{caminho, dados, parcial, agora:[campos com hora do servidor], novo}] gravadas de forma atômica
    async gravar(escritas) {
      const writes = escritas.map(e => {
        const name = RAIZ + '/' + e.caminho;
        if (e.apagar) return { delete: name };
        const w = { update: { name, fields: campos(e.dados) } };
        if (e.parcial) w.updateMask = { fieldPaths: Object.keys(e.dados) };
        if (e.agora) w.updateTransforms = e.agora.map(fieldPath => ({ fieldPath, setToServerValue: 'REQUEST_TIME' }));
        if (e.novo) w.currentDocument = { exists: false };
        return w;
      });
      await pede(API + ':commit', { method: 'POST', headers: await cabecalho(), body: JSON.stringify({ writes }) });
    },
    novoId: () => Array.from(crypto.getRandomValues(new Uint8Array(15)), b => (b % 36).toString(36)).join('')
  };
})();
