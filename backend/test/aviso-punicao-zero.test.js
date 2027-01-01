const test = require('node:test');
const assert = require('node:assert/strict');
const { avisoSemDesconto } = require('../../frontend/src/pages/AdminPunicoes/aviso-zero.mjs');

test('avisa antes de aplicar níveis com desconto zero e permite níveis com valor', () => {
  const escolhidas = [{ chave: 'leve', nome: 'Leve' }, { chave: 'grave', nome: 'Grave' }];
  const aviso = avisoSemDesconto(escolhidas, chave => chave === 'leve' ? 0 : 5);

  assert.equal(aviso, 'Sem desconto de pontos para Leve. Aplicar mesmo assim?');
  assert.equal(avisoSemDesconto(escolhidas, () => 5), '');
});
