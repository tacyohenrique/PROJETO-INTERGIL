const test = require('node:test');
const assert = require('node:assert/strict');
const { validarEntradaHall } = require('../src/edicao/validacao-hall');

const valido = { ano: '2026', turma: '  BLUESTORM  ', pontos: ' 1500 ', instagram: 'https://instagram.com/equipe' };

test('normaliza e aceita dados válidos do Hall', () => {
  assert.deepEqual(validarEntradaHall(valido, {}), {
    dados: { ano: 2026, turma: 'BLUESTORM', pontos: '1500', instagram: 'https://instagram.com/equipe' }
  });
});

test('explica ano ausente, não numérico e fora do intervalo', () => {
  for (const ano of ['', 'abc', '1800', '2101']) {
    assert.match(validarEntradaHall({ ...valido, ano }, {}).erro, /ano válido entre 1900 e 2100/);
  }
});

test('explica equipe vazia e nome longo', () => {
  assert.equal(validarEntradaHall({ ...valido, turma: '  ' }, {}).erro, 'Informe o nome da equipe campeã.');
  assert.match(validarEntradaHall({ ...valido, turma: 'x'.repeat(81) }, {}).erro, /no máximo 80 caracteres/);
});

test('explica link inválido e imagem ausente', () => {
  assert.match(validarEntradaHall({ ...valido, instagram: 'nao-e-link' }, {}).erro, /link válido para o Instagram/);
  assert.equal(validarEntradaHall(valido, null).erro, 'Selecione a imagem da equipe campeã.');
});

test('limita o tamanho do campo opcional de pontos', () => {
  assert.match(validarEntradaHall({ ...valido, pontos: 'x'.repeat(81) }, {}).erro, /pontos deve ter no máximo 80/);
});
