const test = require('node:test');
const assert = require('node:assert/strict');
const { validarMatricula, migrarResponsavelDocumentos } = require('../src/edicao/migrar-responsavel-documentos');

function modeloFake(registro) {
  const chamadas = [];
  return {
    chamadas,
    findOne(filtro) { chamadas.push(['findOne', filtro]); return { lean: async () => registro }; },
    async updateOne(...args) { chamadas.push(['updateOne', ...args]); return { matchedCount: 1 }; }
  };
}

test('valida a matrícula legada sem expor ou persistir valores de entrada', () => {
  assert.equal(validarMatricula(' 12345 '), '12345');
  assert.throws(() => validarMatricula('abc'), /matrícula legada/i);
  assert.throws(() => validarMatricula(undefined), /matrícula legada/i);
});

test('migração padrão só simula e não escreve', async () => {
  const model = modeloFake({ _id: 'synthetic-id', responsavelDocumentos: true });
  assert.deepEqual(await migrarResponsavelDocumentos(model, '12345'), { status: 'dry-run' });
  assert.equal(model.chamadas.some(([nome]) => nome === 'updateOne'), false);
});

test('aplicar marca falso com atualização idempotente e alvo exato', async () => {
  const model = modeloFake({ _id: 'synthetic-id', responsavelDocumentos: true });
  assert.deepEqual(await migrarResponsavelDocumentos(model, '12345', true), { status: 'updated' });
  assert.deepEqual(model.chamadas[1], ['updateOne', { _id: 'synthetic-id', matricula: '12345', responsavelDocumentos: true }, { $set: { responsavelDocumentos: false } }, { runValidators: true }]);
});

test('não grava se a matrícula ou o estado mudaram depois da leitura', async () => {
  const model = modeloFake({ _id: 'synthetic-id', matricula: '12345', responsavelDocumentos: true });
  model.updateOne = async (...args) => { model.chamadas.push(['updateOne', ...args]); return { matchedCount: 0 }; };
  assert.deepEqual(await migrarResponsavelDocumentos(model, '12345', true), { status: 'changed-before-update' });
  assert.deepEqual(model.chamadas[1][1], { _id: 'synthetic-id', matricula: '12345', responsavelDocumentos: true });
});

test('migração de campo ausente usa condição atômica de ausência', async () => {
  const model = modeloFake({ _id: 'synthetic-id', matricula: '12345' });
  await migrarResponsavelDocumentos(model, '12345', true);
  assert.deepEqual(model.chamadas[1][1], { _id: 'synthetic-id', matricula: '12345', responsavelDocumentos: { $exists: false } });
});

test('conta ausente ou já migrada não recebe escrita', async () => {
  const ausente = modeloFake(null);
  assert.deepEqual(await migrarResponsavelDocumentos(ausente, '12345', true), { status: 'not-found' });
  const migrada = modeloFake({ _id: 'synthetic-id', responsavelDocumentos: false });
  assert.deepEqual(await migrarResponsavelDocumentos(migrada, '12345', true), { status: 'already-migrated' });
  assert.equal(ausente.chamadas.some(([nome]) => nome === 'updateOne'), false);
  assert.equal(migrada.chamadas.some(([nome]) => nome === 'updateOne'), false);
});
