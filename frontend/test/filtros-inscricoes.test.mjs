import test from 'node:test';
import assert from 'node:assert/strict';
import { filtrarPorSexoESituacao, reducerFiltros } from '../src/pages/AdminListaInscricoes/filtros.mjs';

test('trocar sexo mantém o filtro de situação selecionado', () => {
  const alunos = [
    { nome: 'Ana', sexo: 'F', inscricao: { modalidades: [] } },
    { nome: 'Bia', sexo: 'F' },
    { nome: 'Caio', sexo: 'M', inscricao: { modalidades: [] } },
    { nome: 'Davi', sexo: 'M' }
  ];
  let filtros = { sexo: 'F', situacao: 'inscritos' };

  assert.deepEqual(filtrarPorSexoESituacao(alunos, filtros).map(aluno => aluno.nome), ['Ana']);
  filtros = reducerFiltros(filtros, { type: 'sexo', value: 'M' });
  assert.equal(filtros.situacao, 'inscritos');
  assert.deepEqual(filtrarPorSexoESituacao(alunos, filtros).map(aluno => aluno.nome), ['Caio']);
});

test('trocar situação mantém o filtro de sexo selecionado', () => {
  const filtros = reducerFiltros({ sexo: 'F', situacao: 'pendentes' }, { type: 'situacao', value: 'inscritos' });

  assert.deepEqual(filtros, { sexo: 'F', situacao: 'inscritos' });
});

test('filtro de sexo não altera a contagem da situação selecionada', () => {
  const alunos = [
    { sexo: 'F', inscricao: { modalidades: [] } },
    { sexo: 'F' },
    { sexo: 'M', inscricao: { modalidades: [] } },
    { sexo: 'M' }
  ];
  const inscritos = sexo => filtrarPorSexoESituacao(alunos, { sexo, situacao: 'inscritos' });

  assert.equal(inscritos('').length, 2);
  assert.equal(inscritos('F').length, 1);
  assert.equal(inscritos('M').length, 1);
});
