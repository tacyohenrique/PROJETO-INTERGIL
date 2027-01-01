export function avisoSemDesconto(escolhidas, pontosDe) {
  const zeradas = escolhidas.filter(({ chave }) => pontosDe(chave) === 0);
  return zeradas.length
    ? 'Sem desconto de pontos para ' + zeradas.map(item => item.nome).join(', ') + '. Aplicar mesmo assim?'
    : '';
}
