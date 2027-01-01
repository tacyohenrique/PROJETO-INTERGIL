const test = require('node:test');
const assert = require('node:assert/strict');
const { mensagemDeFalhaUpload } = require('../src/edicao/mensagem-upload');

test('explica limite de tamanho do brasão', () => {
  assert.deepEqual(mensagemDeFalhaUpload({ code: 'LIMIT_FILE_SIZE' }), {
    status: 400, message: 'A imagem deve ter no máximo 5 MB.'
  });
});

test('explica campo de arquivo inesperado sem expor detalhes do Multer', () => {
  assert.deepEqual(mensagemDeFalhaUpload({ code: 'LIMIT_UNEXPECTED_FILE', message: 'internal detail' }), {
    status: 400, message: 'Envie uma única imagem no campo “Brasão da equipe campeã”.'
  });
});

test('explica formatos aceitos sem devolver a mensagem interna', () => {
  assert.deepEqual(mensagemDeFalhaUpload({ status: 400, message: 'internal detail' }), {
    status: 400, message: 'Formato de imagem não aceito. Envie PNG, JPG, WEBP ou GIF.'
  });
});

test('falha desconhecida mantém resposta genérica e não expõe detalhes', () => {
  assert.deepEqual(mensagemDeFalhaUpload(new Error('secret filesystem path')), {
    status: 500, message: 'Não foi possível receber a imagem agora. Tente novamente.'
  });
});
