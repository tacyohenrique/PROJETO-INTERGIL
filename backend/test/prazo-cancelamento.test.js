const test = require('node:test');
const assert = require('node:assert/strict');
const { podeCancelarInscricao } = require('../../frontend/src/pages/MeuPerfil/prazo.mjs');

test('cancelamento só fica disponível antes do fim oficial das inscrições', () => {
  const fim = '2026-12-03T10:30:00.000Z';
  const prazo = Date.parse(fim);

  assert.equal(podeCancelarInscricao(fim, prazo - 1), true);
  assert.equal(podeCancelarInscricao(fim, prazo), false);
  assert.equal(podeCancelarInscricao(fim, prazo + 1), false);
  assert.equal(podeCancelarInscricao(undefined, prazo - 1), false);
  assert.equal(podeCancelarInscricao('inválido', prazo - 1), false);
});
