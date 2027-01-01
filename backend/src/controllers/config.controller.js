const mongoose = require('mongoose');
const Config = require('../models/config.model');
const LogAcao = require('../models/logAcao.model');
const fs = require('node:fs');
const { protect } = require('../middleware/auth.middleware');
const { fim } = require('../edicao/regras');
let emManutencao = false;
const editais = require('../config/edital-geral');
const { removerSeSemReferencia, serializarComImagem } = require('../edicao/auditoria-imagens');
const { descartarUpload, salvarComUpload } = require('../edicao/upload-compensacao');
const pastaUploads = require('node:path').join(__dirname, '../../uploads');

async function configuracao() {
  const atual = await Config.findOne().sort({ _id: 1 });
  if (atual) return atual;
  return Config.findByIdAndUpdate('000000000000000000002026', { $setOnInsert: { siteName: 'Intergil 2026', logoUrl: '/images/armoriar.webp' } },
    { new: true, upsert: true });
}
async function iniciarManutencao() {
  emManutencao = (await configuracao()).manutencao === true;
}

function verificarManutencao(req, res, next) {
  if (!emManutencao || (req.method === 'GET' && req.path === '/config') ||
      (req.method === 'POST' && req.path === '/auth/login-gestao')) return next();
  const indisponivel = () => res.set('Cache-Control', 'no-store').status(503)
    .json({ manutencao: true, message: 'O Intergil está em manutenção. Tente novamente mais tarde.' });
  if (!req.get('authorization')) return indisponivel();
  return protect(req, res, () => req.user.role === 'gestao' ? next() : indisponivel());
}

async function getConfig(req, res) {
  const atual = await configuracao();
  res.set('Cache-Control', 'no-store');
  const { valoresPunicao: _valoresPunicao, ...publica } = atual.toObject();
  res.json({ ...publica, manutencao: atual.manutencao === true, fimInscricoes: fim, editalDisponivel: fs.existsSync(editais.geral), editalWoDisponivel: fs.existsSync(editais.wo) });
}
async function updateConfig(req, res) {
  const atual = await configuracao();
  const body = req.body || {};
  const { siteName, logoUrl } = body;
  const logoAnterior = atual.logoUrl;
  const mudancas = {};
  if (body.rankingVisivel !== undefined) {
    if (typeof body.rankingVisivel !== 'boolean') return res.status(400).json({ message: 'Informe se o ranking deve ficar visível.' });
  if (atual.rankingVisivel !== body.rankingVisivel) mudancas.rankingVisivel = body.rankingVisivel;
  }
  if (body.manutencao !== undefined) {
    if (typeof body.manutencao !== 'boolean')
      return res.status(400).json({ message: 'Informe se o modo manutenção deve ficar ativo.' });
    if (atual.manutencao !== body.manutencao) mudancas.manutencao = body.manutencao;
  }
  if (typeof siteName === 'string' && siteName.trim() && siteName.trim() !== atual.siteName) mudancas.siteName = siteName.trim();
  if (typeof logoUrl === 'string' && logoUrl.trim() && logoUrl.trim() !== atual.logoUrl) mudancas.logoUrl = logoUrl.trim();
  if (!Object.keys(mudancas).length) return res.json(atual);

  const nomes = { rankingVisivel: 'visibilidade do ranking', manutencao: 'modo de manutenção', siteName: 'nome do site', logoUrl: 'logo do site' };
  const descricao = Object.keys(mudancas).map(chave => nomes[chave]).join(', ');
  const atualizado = await serializarComImagem(() => mongoose.connection.transaction(async session => {
    const salvo = await Config.findByIdAndUpdate(atual._id, { $set: mudancas }, { new: true, session });
    await LogAcao.create([{ autor: `Gestão: ${req.user?.nome || 'Gestão'}`, acao: `Atualizou ${descricao}.` }], { session });
    return salvo;
  }));
  if (logoAnterior !== atualizado.logoUrl)
    await serializarComImagem(() => removerSeSemReferencia(logoAnterior, { diretorio: pastaUploads, dentroDaSecao: true }))
      .catch(erro => console.error('Não foi possível limpar imagem antiga da configuração:', erro.message));
  if (Object.hasOwn(mudancas, 'manutencao')) emManutencao = atualizado.manutencao;
  res.json(atualizado);
}
async function updateLogo(req, res) {
  if (!req.file) return res.status(400).json({ message: 'Selecione uma imagem.' });
  const destino = req.body.destino || 'cartaz';
  if (!['cartaz', 'cabecalho'].includes(destino)) {
    await fs.promises.unlink(req.file.path).catch(() => {});
    return res.status(400).json({ message: 'Selecione o destino da imagem.' });
  }
  const atual = await configuracao();
  const campo = destino === 'cabecalho' ? 'headerLogoUrl' : 'logoUrl';
  const anterior = atual[campo];
  const novoUrl = '/arquivos/' + req.file.filename;
  try {
    const atualizado = await salvarComUpload(req.file, () => serializarComImagem(async () => {
      const config = await mongoose.connection.transaction(async session => {
        const salvo = await Config.findByIdAndUpdate(atual._id, { $set: { [campo]: novoUrl } }, { new: true, session });
        await LogAcao.create([{ autor: `Gestão: ${req.user?.nome || 'Gestão'}`, acao: `Atualizou o logo do ${destino === 'cabecalho' ? 'cabeçalho' : 'cartaz'} do site.` }], { session });
        return salvo;
      });
      if (anterior !== config[campo])
        await removerSeSemReferencia(anterior, { diretorio: pastaUploads, dentroDaSecao: true })
          .catch(erro => console.error('Não foi possível limpar a imagem substituída:', erro.message));
      return config;
    }));
    res.json({ logoUrl: atualizado.logoUrl, headerLogoUrl: atualizado.headerLogoUrl, config: atualizado });
  } catch (erro) {
    await descartarUpload(req.file).catch(() => {});
    throw erro;
  }
}
module.exports = { configuracao, getConfig, updateConfig, updateLogo, iniciarManutencao, verificarManutencao };
