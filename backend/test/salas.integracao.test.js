const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { randomUUID } = require('node:crypto');
const admin = require('../src/controllers/admin.controller');
const Sala = require('../src/models/sala.model');
const LogAcao = require('../src/models/logAcao.model');
const { removerSeSemReferencia } = require('../src/edicao/auditoria-imagens');

const uri = process.env.MONGO_TEST_URI;

test('falha de auditoria reverte criação, edição e exclusão de sala', { skip: !uri }, async t => {
  const dbName = 'test_salas_' + randomUUID();
  await mongoose.connect(uri, { dbName });
  t.after(async () => {
    try {
      if (mongoose.connection.name === dbName) await mongoose.connection.dropDatabase();
    } finally {
      await mongoose.disconnect();
    }
  });
  await Promise.all([Sala.init(), LogAcao.init()]);
  const original = await Sala.create({ nome: 'Original', turma: '101', logo_url: '/images/original.png' });
  const referencias = [
    { nome: `${randomUUID()}.jpg`, caminho: 'api/arquivos', sufixo: '?rev=2' },
    { nome: `${randomUUID()}.jpg`, caminho: 'uploads', sufixo: '#logo-principal' }
  ];
  for (const [index, item] of referencias.entries()) {
    await Sala.create({
      nome: `Referência ${index + 1}`,
      turma: `10${index + 3}`,
      logo_url: `/${item.caminho}/${item.nome}${item.sufixo}`
    });
    const removidos = [];
    const resultado = await removerSeSemReferencia(`/arquivos/${item.nome}`, {
      modelos: [{ modelo: Sala, campos: ['logo_url'] }],
      diretorio: '/tmp/uploads-fixture',
      remover: async arquivo => removidos.push(arquivo)
    });
    assert.equal(resultado, false, `a referência ${item.caminho} precisa preservar o arquivo`);
    assert.deepEqual(removidos, []);
  }
  const antes = await Sala.find().lean();
  // O próprio Mongo rejeita apenas a gravação do log, após a escrita da sala.
  await mongoose.connection.db.command({
    collMod: LogAcao.collection.name,
    validator: { acao: { $exists: false } }
  });

  for (const [operacao, body] of [
    [admin.createSala, { nome: 'Nova', turma: '102' }],
    [admin.updateSala, { nome: 'Editada', logo_url: '/images/nova.png' }],
    [admin.deleteSala, {}]
  ]) {
    const res = {
      status(code) { this.code = code; return this; },
      json(data) { this.data = data; }
    };
    await operacao({ params: { id: original.id }, user: { nome: 'Teste', role: 'gestao' }, body }, res);
    assert.equal(res.code, 500, operacao.name);
    assert.match(res.data.error, /document failed validation/i);
    assert.deepEqual(await Sala.find().lean(), antes, operacao.name);
    assert.equal(await LogAcao.countDocuments(), 0);
  }
});
