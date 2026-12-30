// Opcional: grava a claim role:"admin". Uso: GOOGLE_APPLICATION_CREDENTIALS=/caminho/chave.json node definir-admin.js <UID>
// A chave de serviço NUNCA entra no repositório. Para remover o papel: node definir-admin.js <UID> remover
const { initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
initializeApp();
const [uid, op] = process.argv.slice(2);
if (!uid) { console.error('Informe o UID.'); process.exit(1); }
getAuth().setCustomUserClaims(uid, op === 'remover' ? {} : { role: 'admin' })
  .then(() => getAuth().revokeRefreshTokens(uid))
  .then(() => console.log('Feito. Entre de novo no painel.'));
