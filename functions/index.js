// OPCIONAL (plano Blaze do Firebase). O Admin funciona sem isto. Ainda não testado em um projeto real.
const { onDocumentWritten } = require('firebase-functions/v2/firestore');
const { onSchedule } = require('firebase-functions/v2/scheduler');
const { initializeApp } = require('firebase-admin/app');
const { getFirestore, FieldValue, Timestamp } = require('firebase-admin/firestore');
const { getAuth } = require('firebase-admin/auth');
const Anomalias = require('./anomalias'); // copiado de admin/js no predeploy (firebase.json)
initializeApp();
const db = getFirestore();

// analisa cada save assim que chega, sem depender do botão do painel
exports.analisarSave = onDocumentWritten('saves/{uid}', async e => {
  const depois = e.data.after;
  if (!depois.exists) return;
  const uid = e.params.uid, em = depois.updateTime.toMillis();
  const [antes, perfil] = await Promise.all([db.doc('analises/' + uid).get(), db.doc('players/' + uid).get()]);
  const r = Anomalias.analisarSave(depois.get('dados'), antes.data(), em);
  await Promise.all(r.alertas.map(a => db.doc('alertas/' + uid + '_' + a.tipo + '_' + em)
    .set({ ...a, uid, empresa: perfil.get('empresa') || '', status: 'aberto', em: FieldValue.serverTimestamp() })));
  if (r.resumo) await db.doc('analises/' + uid).set(r.resumo);
});

// banimento também desativa o login (atenção: a pessoa perde o acesso ao chat de suporte)
exports.aplicarBloqueio = onDocumentWritten('bloqueios/{uid}', async e => {
  const tipo = e.data.after.exists ? e.data.after.get('tipo') : 'liberado';
  await getAuth().updateUser(e.params.uid, { disabled: tipo === 'banido' });
  if (tipo !== 'liberado') await getAuth().revokeRefreshTokens(e.params.uid);
});

// limpeza diária das mensagens vencidas, mesmo sem ninguém abrir o painel
exports.limparTickets = onSchedule('every 24 hours', async () => {
  const vencidos = await db.collection('tickets').where('expiraEm', '<', Timestamp.now()).get();
  for (const t of vencidos.docs) {
    if (t.get('status') !== 'encerrado' || t.get('mensagensApagadas')) continue;
    await db.recursiveDelete(t.ref.collection('msgs'));
    await t.ref.update({ mensagensApagadas: true });
  }
});
