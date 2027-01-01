function validarEntradaHall(body = {}, arquivo) {
  const anoTexto = typeof body.ano === 'string' ? body.ano.trim() : body.ano;
  const ano = Number(anoTexto);
  if (!anoTexto || !Number.isSafeInteger(ano) || ano < 1900 || ano > 2100) {
    return { erro: 'Informe um ano válido entre 1900 e 2100.' };
  }

  const turma = typeof body.turma === 'string' ? body.turma.trim() : '';
  if (!turma) return { erro: 'Informe o nome da equipe campeã.' };
  if (turma.length > 80) return { erro: 'O nome da equipe deve ter no máximo 80 caracteres.' };

  const pontos = body.pontos == null ? '' : String(body.pontos).trim();
  if (pontos.length > 80) return { erro: 'O campo de pontos deve ter no máximo 80 caracteres.' };

  const instagram = body.instagram == null ? '' : String(body.instagram).trim();
  if (instagram) {
    try {
      const url = new URL(instagram);
      if (!['http:', 'https:'].includes(url.protocol)) throw new Error('scheme');
    } catch {
      return { erro: 'Informe um link válido para o Instagram ou deixe o campo vazio.' };
    }
  }

  if (!arquivo) return { erro: 'Selecione a imagem da equipe campeã.' };
  return { dados: { ano, turma, pontos, instagram } };
}

module.exports = { validarEntradaHall };
