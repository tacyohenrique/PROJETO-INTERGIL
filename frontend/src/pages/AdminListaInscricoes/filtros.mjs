export function reducerFiltros(state, action) {
  if (action.type === 'sexo') return { ...state, sexo: action.value };
  if (action.type === 'situacao') return { ...state, situacao: action.value };
  return state;
}

export function filtrarPorSexoESituacao(alunos, { sexo = '', situacao = 'todos' } = {}) {
  return alunos.filter(aluno =>
    (!sexo || aluno.sexo === sexo) &&
    (situacao !== 'inscritos' || Boolean(aluno.inscricao)) &&
    (situacao !== 'pendentes' || !aluno.inscricao)
  );
}
