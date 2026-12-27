const assert = require('node:assert/strict');
const { execFileSync, spawnSync } = require('node:child_process');
const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const Gestao = require('/app/src/models/gestao.model');
const Monitor = require('/app/src/models/monitor.model');

const senha = 'senha-sintetica-sessao';
const outraSenha = 'outra-senha-sintetica';

async function chamar(caminho, { token, corpo } = {}) {
  const resposta = await fetch('http://127.0.0.1:3001/api' + caminho, {
    method: corpo ? 'POST' : 'GET',
    headers: { ...(corpo && { 'Content-Type': 'application/json' }), ...(token && { Authorization: 'Bearer ' + token }) },
    body: corpo && JSON.stringify(corpo)
  });
  return { status: resposta.status, dados: await resposta.json() };
}

async function conferirConta({ modelo, conta, entrar, painel }) {
  const abrir = async token => (await chamar(painel, { token })).status;
  const primeira = await entrar(senha);
  assert.equal(primeira.status, 200);
  assert.equal(primeira.dados.user.selo, undefined);
  assert.equal(await abrir(primeira.dados.token), 200);

  await modelo.updateOne({ _id: conta._id }, { $set: { senha: await bcrypt.hash(outraSenha, 4) } });
  assert.equal(await abrir(primeira.dados.token), 401, 'trocar a senha encerra a sessão antiga');
  assert.equal((await entrar(senha)).status, 401);
  const segunda = await entrar(outraSenha);
  assert.equal(await abrir(segunda.dados.token), 200);

  await modelo.updateOne({ _id: conta._id }, { $set: { ativo: false } });
  assert.equal(await abrir(segunda.dados.token), 401, 'desativar a conta encerra a sessão');
  assert.equal((await entrar(outraSenha)).status, 401);

  await modelo.updateOne({ _id: conta._id }, { $set: { ativo: true } });
  assert.equal(await abrir(segunda.dados.token), 200);
  await modelo.deleteOne({ _id: conta._id });
  assert.equal(await abrir(segunda.dados.token), 401, 'remover a conta encerra a sessão');
}

async function testar() {
  assert.match(process.env.MONGO_URI || '', /^mongodb:\/\/mongo:27017\/intergil2026\?/);
  await mongoose.connect(process.env.MONGO_URI);
  const hash = await bcrypt.hash(senha, 4);

  const nome = 'Gestão sintética da sessão';
  await conferirConta({
    modelo: Gestao, conta: await Gestao.create({ nome, senha: hash }), painel: '/admin/punicoes',
    entrar: atual => chamar('/auth/login-gestao', { corpo: { nome, senha: atual } })
  });

  const matricula = '99002001';
  const monitor = await Monitor.create({ nome: 'Monitor sintético da sessão', matricula, senha: hash, modalidadesIds: [103] });
  const rodar = (arquivo, argumentos, input) => spawnSync(process.execPath, ['src/edicao/' + arquivo, ...argumentos], { input, encoding: 'utf8' });
  const cobranca = opcao => execFileSync(process.execPath, ['src/edicao/cobranca-documentos.js', matricula, opcao], { encoding: 'utf8' });
  const marcado = async () => (await Monitor.findById(monitor._id).lean()).naoCobrarDocumentos;
  cobranca('nao-cobrar');
  assert.equal(await marcado(), true);
  cobranca('cobrar');
  assert.equal(await marcado(), false);
  assert.equal(rodar('cobranca-documentos.js', ['99002999', 'cobrar']).status, 1);

  const antigas = rodar('conferir-senhas.js', [], senha + '\n');
  assert.equal(antigas.status, 2);
  assert.match(antigas.stdout, /Trocar a senha: monitoria 99002001/);
  assert(!antigas.stdout.includes(senha));
  assert.equal(rodar('conferir-senhas.js', [], 'nunca-usada-em-conta\n').status, 0);

  await conferirConta({
    modelo: Monitor, conta: monitor, painel: '/monitor/horarios',
    entrar: atual => chamar('/auth/login-monitor', { corpo: { matricula, senha: atual } })
  });
  console.log('Sessão da equipe: ok');
}

testar().catch(erro => { console.error(erro); process.exitCode = 1; }).finally(() => mongoose.disconnect());
