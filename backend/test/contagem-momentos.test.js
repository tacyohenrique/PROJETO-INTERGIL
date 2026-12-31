const test = require('node:test');
const assert = require('node:assert/strict');
const { pipelineTotalFotos } = require('../src/edicao/contagem-momentos');

test('conta somente mídia pronta e inclui publicação legada sem lista de mídias', () => {
  const pipeline = pipelineTotalFotos({ estado: { $nin: ['rascunho', 'retirado'] }, assunto: 'modalidade', tipo: 'foto' });
  assert.deepEqual(pipeline[0].$match, { estado: { $nin: ['rascunho', 'retirado'] }, assunto: 'modalidade', tipo: 'foto' });
  assert.deepEqual(pipeline[1].$project.prontas.$filter.cond, { $eq: ['$$midia.estado', 'pronta'] });
  assert.deepEqual(pipeline[1].$project.midiasAusentes, { $in: [{ $type: '$midias' }, ['missing', 'null']] });
  assert.deepEqual(pipeline[2].$project.fotos.$cond[2].$cond[1], 1);
  assert.deepEqual(pipeline[3].$group.total, { $sum: '$fotos' });
});

test('pipeline não inclui cursor de paginação no total do álbum', () => {
  const pipeline = pipelineTotalFotos({ tipo: 'foto', formato: 'Livre' });
  assert.equal(pipeline[0].$match._id, undefined);
  assert.equal(pipeline[0].$match.formato, 'Livre');
});
