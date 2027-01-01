const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { LIMITE, normalizarBusca, cursorDeLog, decodificarCursor, filtroDeLogs } = require('../src/edicao/consulta-logs');

test('limita a busca e trata texto como texto literal, não como regex', () => {
  assert.deepEqual(normalizarBusca('  sala.*  '), { busca: 'sala.*' });
  const filtro = filtroDeLogs('sala.*', null);
  assert.equal(filtro.$and[0].$or[0].autor.source, 'sala\\.\\*');
  assert.equal(normalizarBusca('x'.repeat(101)).erro, 'A busca deve ter no máximo 100 caracteres.');
  assert.equal(normalizarBusca(['gestão']).erro, 'A busca precisa ser um texto.');
});

test('cursor preserva data e identificador para paginação sem sobreposição', () => {
  const log = { _id: new mongoose.Types.ObjectId(), timestamp: new Date('2026-12-31T12:00:00.000Z') };
  const decodificado = decodificarCursor(cursorDeLog(log));
  assert.equal(decodificado.cursor.data.toISOString(), log.timestamp.toISOString());
  assert.equal(String(decodificado.cursor.id), String(log._id));
  const filtro = filtroDeLogs('', decodificado.cursor);
  assert.equal(filtro.$and[0].$or[0].timestamp.$lt.toISOString(), log.timestamp.toISOString());
  assert.equal(String(filtro.$and[0].$or[1]._id.$lt), String(log._id));
  assert.equal(LIMITE, 100);
});

test('cursor inválido é recusado com orientação de recarregar', () => {
  assert.match(decodificarCursor('nao-e-cursor').erro, /Recarregue a lista/);
  assert.match(decodificarCursor('x'.repeat(129)).erro, /Recarregue a lista/);
});
