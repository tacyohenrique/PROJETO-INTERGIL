const test = require('node:test');
const assert = require('node:assert/strict');
const { validar, conflitos } = require('../src/edicao/agenda');
const horarios = require('../src/edicao/horarios');
const jogo = { data: '2026-12-02', inicio: '13:10', fim: '14:30' };

test('recusa datas inexistentes e horas inválidas e aceita horário a definir', () => {
  for (const erro of [{ data: '2026-02-30' }, { inicio: '24:00' }, { fim: '13:10' }])
    assert.throws(() => validar({ ...jogo, ...erro }), { status: 400 });
  assert.equal(validar({ data: jogo.data, aDefinir: true }).horario, 'A definir');
});

test('identifica o choque do vôlei e permite intervalos consecutivos', () => {
  const agenda = [{ nome: 'Vôlei', horarios: horarios.volei }];
  const quadra = { local: 'Quadra', ...validar(jogo) };
  assert.equal(conflitos(agenda, quadra).length, 2);
  assert.equal(conflitos(agenda, { ...quadra, horario: '12:00–13:00' }).length, 0);
  assert.equal(conflitos(agenda, { ...quadra, local: 'Sala 1' }).length, 0);
});
