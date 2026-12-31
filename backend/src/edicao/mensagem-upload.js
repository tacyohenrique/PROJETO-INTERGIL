function mensagemDeFalhaUpload(error) {
  if (error?.code === 'LIMIT_FILE_SIZE') {
    return { status: 400, message: 'A imagem deve ter no máximo 5 MB.' };
  }
  if (error?.code === 'LIMIT_UNEXPECTED_FILE') {
    return { status: 400, message: 'Envie uma única imagem no campo “Brasão da equipe campeã”.' };
  }
  if (error?.status === 400) {
    return { status: 400, message: 'Formato de imagem não aceito. Envie PNG, JPG, WEBP ou GIF.' };
  }
  return { status: 500, message: 'Não foi possível receber a imagem agora. Tente novamente.' };
}

module.exports = { mensagemDeFalhaUpload };
