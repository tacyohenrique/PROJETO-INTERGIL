const test = require('node:test');
const assert = require('node:assert/strict');
const { descartarUpload, salvarComUpload } = require('../src/edicao/upload-compensacao');

test('descarta o arquivo sintético quando os dados do Hall falham na validação', async () => {
  const removidos = [];
  assert.equal(await descartarUpload({ path: '/tmp/fixture.webp' }, async (arquivo, opcoes) => removidos.push([arquivo, opcoes])), true);
  assert.deepEqual(removidos, [['/tmp/fixture.webp', { force: true }]]);
});

test('compensa o upload se a gravação no banco falhar e preserva o erro original', async () => {
  const removidos = [];
  await assert.rejects(
    salvarComUpload({ path: '/tmp/fixture.webp' }, async () => { throw new Error('falha sintética'); }, async arquivo => removidos.push(arquivo)),
    /falha sintética/
  );
  assert.deepEqual(removidos, ['/tmp/fixture.webp']);
});

test('não tenta remover arquivo quando o upload não existe', async () => {
  let chamadas = 0;
  assert.equal(await descartarUpload(null, async () => { chamadas++; }), false);
  assert.equal(chamadas, 0);
});
