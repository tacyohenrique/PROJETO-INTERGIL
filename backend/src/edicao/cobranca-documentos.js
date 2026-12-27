// Executar dentro do contêiner. Tira uma conta de monitoria da lista de documentos pendentes, ou devolve.
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const Monitor = require('../models/monitor.model');

(async () => {
  const [login, opcao] = process.argv.slice(2);
  if (!login || !['cobrar', 'nao-cobrar'].includes(opcao)) throw new Error('Uso: cobranca-documentos.js login cobrar|nao-cobrar');
  await connectDB({ dbName: 'intergil2026' });
  const { matchedCount } = await Monitor.updateOne({ matricula: login }, { $set: { naoCobrarDocumentos: opcao === 'nao-cobrar' } });
  if (!matchedCount) throw new Error('Conta de monitoria não encontrada.');
  console.log(opcao === 'nao-cobrar' ? 'Conta fora da lista de documentos pendentes.' : 'Conta de volta à lista de documentos pendentes.');
})().catch(erro => { console.error(erro.message); process.exitCode = 1; }).finally(() => mongoose.disconnect());
