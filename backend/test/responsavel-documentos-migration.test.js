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
  assert.deepEqual(model.chamadas[1], ['updateOne', { _id: 'synthetic-id' }, { $set: { responsavelDocumentos: false } }, { runValidators: true }]);
});

test('conta ausente ou já migrada não recebe escrita', async () => {
  const ausente = modeloFake(null);
  assert.deepEqual(await migrarResponsavelDocumentos(ausente, '12345', true), { status: 'not-found' });
  const migrada = modeloFake({ _id: 'synthetic-id', responsavelDocumentos: false });
  assert.deepEqual(await migrarResponsavelDocumentos(migrada, '12345', true), { status: 'already-migrated' });
  assert.equal(ausente.chamadas.some(([nome]) => nome === 'updateOne'), false);
  assert.equal(migrada.chamadas.some(([nome]) => nome === 'updateOne'), false);
});
