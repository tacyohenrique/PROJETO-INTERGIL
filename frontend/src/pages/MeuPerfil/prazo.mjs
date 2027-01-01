export function podeCancelarInscricao(fim, agora = Date.now()) {
  const prazo = Date.parse(fim);
  return Number.isFinite(prazo) && agora < prazo;
}
