const test = require('node:test');
const assert = require('node:assert/strict');
const fila = () => Object.assign(new Error(), { response: { status: 429 } });

test('retoma apenas a operação em espera e limita as tentativas', async () => {
  const { aguardarVez } = await import('../../frontend/src/pages/AdminMomentos/aguardarVez.mjs');
  const { signal } = new AbortController();
  let tentativas = 0;
  const status = [];
  const resultado = await aguardarVez(() => {
    if (++tentativas < 3) throw fila();
    return 42;
  }, signal, espera => status.push(espera), 1);
  assert.equal(resultado, 42);
  assert.deepEqual(status, [true, false, true, false]);
  await assert.rejects(aguardarVez(() => { throw fila(); }, signal, () => {}, 1), /fila continua/);
});

test('pausar cancela a espera sem tentar outro trecho', async () => {
  const { aguardarVez } = await import('../../frontend/src/pages/AdminMomentos/aguardarVez.mjs');
  const controller = new AbortController();
  let tentativas = 0;
  await assert.rejects(aguardarVez(() => {
    tentativas++;
    throw fila();
  }, controller.signal, espera => { if (espera) controller.abort(); }), { name: 'AbortError' });
  assert.equal(tentativas, 1);
});
