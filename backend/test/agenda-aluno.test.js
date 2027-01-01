const test = require('node:test');
const assert = require('node:assert/strict');

test('mostra somente horários Gerais ou do formato escolhido', async () => {
  const { agendaDaInscricao } = await import('../../frontend/src/pages/MeuPerfil/agenda.mjs');
  const agenda = agendaDaInscricao(['10-0'], [{ _id: 10, nome: 'Futsal', submodalidades: [{ nome: 'Masculino' }],
    horarios: [
      { categoria: 'Masculino', data: '2026-12-01', horario: '09:00–10:00', local: 'Quadra' },
      { categoria: 'Feminino', data: '2026-12-01', horario: '10:00–11:00', local: 'Quadra' },
      { categoria: 'Geral', data: '2026-12-02', horario: '09:00–10:00', local: 'Pátio' }
    ] }]);
  assert.deepEqual(agenda.map(item => item.categoria), ['Masculino', 'Geral']);
});

test('avisa conflitos de horários sobrepostos no mesmo dia e ignora consecutivos ou a definir', async () => {
  const { conflitosDaAgenda } = await import('../../frontend/src/pages/MeuPerfil/agenda.mjs');
  const base = { data: '2026-12-01', local: 'Quadra' };
  const agenda = [
    { ...base, modalidade: 'A', horario: '09:00–10:00' },
    { ...base, modalidade: 'B', horario: '09:30–10:30' },
    { ...base, modalidade: 'C', horario: '10:30–11:30' },
    { ...base, modalidade: 'D', horario: 'A definir' }
  ];
  assert.equal(conflitosDaAgenda(agenda).length, 1);
});

test('não duplica um horário Geral quando há duas escolhas da mesma modalidade', async () => {
  const { agendaDaInscricao } = await import('../../frontend/src/pages/MeuPerfil/agenda.mjs');
  const modalidade = { _id: 12, nome: 'Corrida', submodalidades: [{ nome: '100 m' }, { nome: '200 m' }],
    horarios: [{ _id: 'h1', categoria: 'Geral', data: '2026-12-01', horario: '09:00–10:00', local: 'Pista' }] };
  assert.equal(agendaDaInscricao(['12-0', '12-1'], [modalidade]).length, 1);
});

test('inscrição legada só com ID conserva os horários específicos da modalidade', async () => {
  const { agendaDaInscricao } = await import('../../frontend/src/pages/MeuPerfil/agenda.mjs');
  const modalidade = { _id: 13, nome: 'Vôlei', submodalidades: [{ nome: 'Masculino' }, { nome: 'Feminino' }],
    horarios: [
      { categoria: 'Masculino', data: '2026-12-01', horario: '09:00–10:00', local: 'Quadra' },
      { categoria: 'Feminino', data: '2026-12-01', horario: '10:00–11:00', local: 'Quadra' }
    ] };
  assert.equal(agendaDaInscricao(['13'], [modalidade]).length, 2);
});

test('formata a data em português sem alterar o dia local', async () => {
  const { dataDoHorario } = await import('../../frontend/src/pages/MeuPerfil/agenda.mjs');
  assert.match(dataDoHorario('2026-12-01'), /terça-feira/i);
  assert.equal(dataDoHorario(''), 'Data a definir');
});

test('cada opção da edição recebe seus blocos, sem duplicar horários compartilhados', async () => {
  const { agendaDaInscricao, conflitosDaAgenda } = await import('../../frontend/src/pages/MeuPerfil/agenda.mjs');
  const horarios = require('../src/edicao/horarios');
  const modalidades = require('../src/edicao/catalogo').modalidades.map(m => ({ ...m, horarios: horarios[m.slug] }));
  const codigos = modalidades.flatMap(m => m.submodalidades.map((_, i) => m._id + '-' + i));
  const agenda = (...ids) => agendaDaInscricao(ids, modalidades);
  assert.equal(codigos.filter(id => !agenda(id).length).length, 0);
  assert.equal(agenda(...codigos).length, Object.values(horarios).flat().length);
  for (const [id, categorias] of Object.entries({
    '101-0': ['Masculino', 'Fases finais'], '103-2': ['Dupla feminina'],
    '107-1': ['3×3 feminino e masculino'], '107-3': ['5x5 feminino'],
    '112-4': ['Revezamento'], '112-2': ['100 m e 200 m'],
    '127-2': ['Cosplay'], '127-1': ['RPG de mesa, PVP e Card Game']
  })) assert.deepEqual(agenda(id).map(h => h.categoria), categorias, id);
  assert.equal(conflitosDaAgenda([...agenda('101-0'), { data: '01/12/2026', horario: '08:00–09:00' }]).length, 1);
});
