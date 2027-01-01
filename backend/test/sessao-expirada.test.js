const test = require('node:test');
const assert = require('node:assert/strict');
test('retorna cada perfil para o portal correto após expiração', async () => {
  const { rotaLoginExpirada } = await import('../../frontend/src/context/sessao-expirada.mjs');
  assert.equal(rotaLoginExpirada({ role: 'gestao' }), '/login-admin');
  assert.equal(rotaLoginExpirada({ role: 'monitor' }), '/login-monitor');
  assert.equal(rotaLoginExpirada({ role: 'aluno' }), '/login');
  assert.equal(rotaLoginExpirada(null), '/login');
});

test('avisa a pessoa para entrar novamente', async () => {
  const { avisoSessaoExpirada } = await import('../../frontend/src/context/sessao-expirada.mjs');
  assert.match(avisoSessaoExpirada, /sessão expirou/i);
  assert.match(avisoSessaoExpirada, /Entre novamente/);
});
