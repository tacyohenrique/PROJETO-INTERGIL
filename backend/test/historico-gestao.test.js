const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const LogAcao = require('../src/models/logAcao.model');
const { getLogs } = require('../src/controllers/admin.controller');
const Momento = require('../src/models/momento.model');
const Modalidade = require('../src/models/modalidade.model');
const Sala = require('../src/models/sala.model');
const momentosController = require('../src/controllers/momentos.controller');
const { decodificarCursor } = require('../src/edicao/consulta-logs');

function resposta() {
  return {
    headers: {},
    set(nome, valor) { this.headers[nome] = valor; return this; },
    status(valor) { this.statusCode = valor; return this; },
    json(valor) { this.body = valor; return this; }
  };
}

test('busca no histórico usa filtro literal, limite e paginação estável', async () => {
  const original = LogAcao.find;
  const registros = Array.from({ length: 101 }, (_, indice) => ({
    _id: new mongoose.Types.ObjectId((1000 + indice).toString(16).padStart(24, '0')),
    timestamp: new Date(Date.UTC(2026, 11, 31, 12, 0, 0, 100 - indice)),
    autor: 'Gestão: Exemplo', acao: `Ação ${indice}`
  }));
  let filtro;
  let ordenacao;
  let limite;
  LogAcao.find = valor => {
    filtro = valor;
    const query = {
      select() { return this; },
      sort(valorOrdenacao) { ordenacao = valorOrdenacao; return this; },
      limit(valorLimite) { limite = valorLimite; return this; },
      lean() { return Promise.resolve(registros); }
    };
    return query;
  };
  try {
    const res = resposta();
    await getLogs({ query: { busca: 'ação.*' } }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.headers['Cache-Control'], 'no-store');
    assert.equal(res.body.itens.length, 100);
    assert.ok(res.body.proximoCursor);
    assert.equal(limite, 101);
    assert.deepEqual(ordenacao, { timestamp: -1, _id: -1 });
    assert.equal(filtro.$and[0].$or[1].acao.source, 'ação\\.\\*');
    assert.equal(decodificarCursor(res.body.proximoCursor).cursor.id.toString(), registros[99]._id.toString());
  } finally { LogAcao.find = original; }
});

test('busca longa retorna instrução sem consultar o banco', async () => {
  const original = LogAcao.find;
  let consultou = false;
  LogAcao.find = () => { consultou = true; throw new Error('não deveria consultar'); };
  try {
    const res = resposta();
    await getLogs({ query: { busca: 'x'.repeat(101) } }, res);
    assert.equal(res.statusCode, 400);
    assert.match(res.body.message, /no máximo 100 caracteres/);
    assert.equal(consultou, false);
  } finally { LogAcao.find = original; }
});

test('cria e registra o álbum uma vez, sem registrar quando ele já existe', async () => {
  const originais = {
    transaction: mongoose.connection.transaction,
    findById: Modalidade.findById,
    countDocuments: Sala.countDocuments,
    findOne: Momento.findOne,
    create: Momento.create,
    criarLog: LogAcao.create
  };
  const id = new mongoose.Types.ObjectId();
  const chamada = { body: { modalidade: '1', formato: '', salas: [] }, user: { id: 'gestao-sintetica', role: 'gestao', nome: 'Gestão' } };
  const respostaCriada = resposta();
  let existente = null;
  let logs = 0;
  let criacoes = 0;
  const acoes = [];
  mongoose.connection.transaction = operacao => operacao({});
  Modalidade.findById = () => ({
    select(campo) { this.campo = campo; return this; },
    lean() { return Promise.resolve(this.campo === 'nome' ? { nome: 'Vôlei' } : { submodalidades: [] }); }
  });
  Sala.countDocuments = async () => 0;
  Momento.findOne = () => ({ session() { return this; }, lean() { return Promise.resolve(existente); } });
  Momento.create = async ([dados]) => { criacoes += 1; return [{ ...dados, _id: id }]; };
  LogAcao.create = async ([registro]) => { logs += 1; acoes.push(registro.acao); };
  try {
    await momentosController.abrirAlbum(chamada, respostaCriada);
    assert.equal(criacoes, 1);
    assert.equal(logs, 1);
    assert.match(acoes[0], /^Criou o álbum Vôlei/);
    existente = { _id: id, titulo: 'Vôlei', tipo: 'foto', estado: 'rascunho', assunto: 'modalidade', midias: [] };
    const respostaExistente = resposta();
    await momentosController.abrirAlbum(chamada, respostaExistente);
    assert.equal(criacoes, 1);
    assert.equal(logs, 1);
  } finally {
    mongoose.connection.transaction = originais.transaction;
    Modalidade.findById = originais.findById;
    Sala.countDocuments = originais.countDocuments;
    Momento.findOne = originais.findOne;
    Momento.create = originais.create;
    LogAcao.create = originais.criarLog;
  }
});
