'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const mongoose = require('mongoose');
const admin = require('../src/controllers/admin.controller');
const Sala = require('../src/models/sala.model');
const Aluno = require('../src/models/aluno.model');
const { Controle } = require('../src/edicao/iniciar');
const LogAcao = require('../src/models/logAcao.model');

async function executar(handler, { body = {}, id } = {}) {
  const res = {
    status(code) { this.statusCode = code; return this; },
    json(value) { this.value = value; return this; }
  };
  await handler({ params: { id }, body, user: { nome: 'Fixture', role: 'gestao' } }, res);
  return res;
}

const uri = process.env.MONGO_TEST_URI;
if (!uri && process.env.GITHUB_ACTIONS === 'true')
  throw new Error('O CI precisa executar as regressões de concorrência com MONGO_TEST_URI da réplica isolada.');
test('salas: concorrência, auditoria e recuperação em réplica descartável', { skip: !uri }, async t => {
  const parsed = new URL(uri);
  assert.ok(parsed.protocol === 'mongodb:' && !parsed.username && !parsed.password &&
    ['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname) &&
    [...parsed.searchParams.keys()].every(key => ['replicaSet', 'directConnection'].includes(key)) &&
    parsed.searchParams.get('replicaSet'), 'MONGO_TEST_URI deve indicar uma réplica isolada de teste');
  const dbName = 'test_salas_integridade_' + randomUUID();
  await mongoose.connect(uri, { dbName, serverSelectionTimeoutMS: 5000, directConnection: true, monitorCommands: true });
  t.after(async () => {
    try {
      if (mongoose.connection.name === dbName) await mongoose.connection.dropDatabase();
    } finally { await mongoose.disconnect(); }
  });
  const hello = await mongoose.connection.db.admin().command({ hello: 1 });
  assert.equal(hello.setName, parsed.searchParams.get('replicaSet'));
  assert.equal(hello.isWritablePrimary, true, 'a réplica deve ter primário gravável');
  await Promise.all([Sala.init(), LogAcao.init(), Aluno.init(), Controle.init()]);
  await Controle.create({ _id: 'vagas', versao: 0 });

  await t.test('duas grafias da mesma turma em paralelo geram uma sala e um log', async () => {
    const resultados = await Promise.all(['1-A DS', '1a ds'].map((turma, i) =>
      executar(admin.createSala, { body: { nome: 'Teste ' + i, turma } })));
    assert.deepEqual(resultados.map(r => r.statusCode).sort(), [201, 409]);
    const salas = await Sala.find().lean();
    assert.equal(salas.length, 1);
    const logs = await LogAcao.find().lean();
    assert.equal(logs.length, 1);
    assert.ok(logs[0].acao.includes(salas[0].nome));
  });

  await t.test('editar duas salas para a mesma turma não produz duas vitórias', async () => {
    const salas = await Sala.create([{ nome: 'A', turma: '2ADS' }, { nome: 'B', turma: '2BDS' }]);
    const antes = await LogAcao.countDocuments();
    const normalizar = t => t.toUpperCase().replace(/[ -]/g, '');
    const respostas = await Promise.all(salas.map((sala, i) =>
      executar(admin.updateSala, { id: sala.id, body: { turma: ['3-ADM', '3 adm'][i] } })));
    assert.deepEqual(respostas.map(r => r.statusCode).sort(), [200, 409]);
    const atualizadas = await Sala.find({ _id: { $in: salas.map(s => s.id) } }).lean();
    assert.equal(atualizadas.filter(s => normalizar(s.turma) === '3ADM').length, 1);
    assert.equal(atualizadas.filter(s => ['2ADS', '2BDS'].includes(s.turma)).length, 1);
    assert.equal(await LogAcao.countDocuments(), antes + 1);
  });

  await t.test('outra conexão confirma uma importação antes da exclusão: sala de aluno ativo não some', async () => {
    const sala = await Sala.create({ nome: 'Sala compartilhada', turma: '1ADM' });
    const antes = await LogAcao.countDocuments();
    const versaoInicial = (await Controle.findById('vagas').lean()).versao;
    const gestao = mongoose.connection.getClient();
    // Outro cliente, não a mesma sessão ou a fila em memória do controller.
    const importacao = await mongoose.createConnection(uri, { dbName, directConnection: true }).asPromise();
    const session = await importacao.startSession();
    let observar;
    try {
      session.startTransaction();
      const db = importacao.db;
      const guarda = await db.collection(Controle.collection.name).updateOne({ _id: 'vagas' },
        { $inc: { versao: 1 } }, { session });
      assert.equal(guarda.matchedCount, 1);
      assert.ok(await db.collection(Sala.collection.name).findOne({ _id: sala._id }, { session }));
      await db.collection(Aluno.collection.name).insertOne({
        nome: 'Estudante fictício', turma: sala.turma, ativo: true, n_inscricao: '147'
      }, { session });

      // Sem sleep: a versão antiga chega ao delete sem ver o aluno ainda não commitado.
      // A versão corrigida tenta obter a guarda compartilhada antes de decidir.
      const inicio = new Promise(resolve => {
        observar = e => {
          if (e.databaseName !== dbName) return;
          if (e.command.update === Controle.collection.name || e.command.findAndModify === Controle.collection.name
              || e.command.delete === Sala.collection.name) resolve();
        };
        gestao.on('commandStarted', observar);
      });
      const remocao = executar(admin.deleteSala, { id: sala.id });
      await Promise.race([inicio, remocao]);
      await session.commitTransaction();
      const res = await remocao;
      assert.equal(res.statusCode, 409, 'uma importação não pode deixar um aluno ativo sem sua sala');
      assert.ok(await Sala.exists({ _id: sala.id }));
      assert.equal(await Aluno.countDocuments({ turma: sala.turma, ativo: true }), 1);
      assert.equal(await LogAcao.countDocuments(), antes);
      assert.equal((await Controle.findById('vagas').lean()).versao, versaoInicial + 1,
        'a transação de exclusão recusada não incrementa a guarda');
    } finally {
      if (observar) gestao.off('commandStarted', observar);
      try {
        if (session.inTransaction()) await session.abortTransaction();
        await session.endSession();
      } finally { await importacao.close(); }
    }
  });

  await t.test('falha do log reverte a escrita e a próxima tentativa pode concluir', async () => {
    // A falha anterior (caso falhe o subteste) não deve ocultar este caso.
    const sala = await Sala.create({ nome: 'Recuperação', turma: '3BDS' });
    const antes = await LogAcao.countDocuments();
    const db = mongoose.connection.db;
    const salvarNome = () => executar(admin.updateSala, { id: sala.id, body: { nome: 'Nome corrigido' } });
    await db.command({ collMod: LogAcao.collection.name, validator: { acao: { $exists: false } } });
    try {
      assert.equal((await salvarNome()).statusCode, 500);
      assert.equal((await Sala.findById(sala.id).lean()).nome, 'Recuperação');
      assert.equal(await LogAcao.countDocuments(), antes);
    } finally {
      await db.command({ collMod: LogAcao.collection.name, validator: {} });
    }
    assert.equal((await salvarNome()).statusCode, 200);
    assert.equal((await Sala.findById(sala.id).lean()).nome, 'Nome corrigido');
    assert.equal(await LogAcao.countDocuments(), antes + 1);
    // Dois pedidos de remoção não podem gerar duas entradas de auditoria.
    const respostas = await Promise.all([1, 2].map(() => executar(admin.deleteSala, { id: sala.id })));
    const status = respostas.map(r => r.statusCode).sort();
    assert.equal(status[0], 200);
    assert.ok([404, 409].includes(status[1]));
    assert.equal(await Sala.findById(sala.id).lean(), null);
    assert.equal(await LogAcao.countDocuments(), antes + 2);
  });
});
