const mongoose = require('mongoose');
const Hall = require('../models/hall.model');
const LogAcao = require('../models/logAcao.model');
const path = require('node:path');
const { removerSeSemReferencia, serializarComImagem } = require('../edicao/auditoria-imagens');
const { validarEntradaHall } = require('../edicao/validacao-hall');
const { descartarUpload, salvarComUpload } = require('../edicao/upload-compensacao');
const pastaUploads = path.join(__dirname, '../../uploads');

exports.getHall = async (req, res) => {
  try {
    const hall = await Hall.find().sort({ ano: -1 });
    res.json(hall);
  } catch (error) {
    res.status(500).json({ message: 'Erro ao buscar Hall.' });
  }
};

exports.createEntry = async (req, res) => {
  try {
    const validacao = validarEntradaHall(req.body, req.file);
    if (validacao.erro) {
      await descartarUpload(req.file);
      return res.status(400).json({ message: validacao.erro });
    }
    const logo_path = `/arquivos/${req.file.filename}`;
    const novo = await salvarComUpload(req.file, () => mongoose.connection.transaction(async session => {
      const [criado] = await Hall.create([{ ...validacao.dados, logo_path }], { session });
      await LogAcao.create([{ autor: `Gestão: ${req.user?.nome || 'Gestão'}`, acao: `Adicionou ${criado.turma} ao Hall da Fama (${criado.ano}).` }], { session });
      return criado;
    }));
    res.status(201).json(novo);
  } catch (error) {
    await descartarUpload(req.file).catch(() => {});
    if (error.code === 11000) return res.status(409).json({ message: 'Já existe um campeão cadastrado para esse ano.' });
    if (error.name === 'ValidationError' || error.name === 'CastError')
      return res.status(400).json({ message: 'Confira o ano, o nome da equipe e os campos opcionais.' });
    console.error('Falha ao salvar campeão no Hall:', error);
    res.status(500).json({ message: 'Não foi possível salvar o campeão agora. Tente novamente.' });
  }
};

exports.deleteEntry = async (req, res) => {
  try {
    const removido = await serializarComImagem(async () => {
      const item = await mongoose.connection.transaction(async session => {
        const existente = await Hall.findById(req.params.id).session(session);
        if (!existente) return null;
        await Hall.deleteOne({ _id: existente._id }, { session });
        await LogAcao.create([{ autor: `Gestão: ${req.user?.nome || 'Gestão'}`, acao: `Removeu ${existente.turma} do Hall da Fama (${existente.ano}).` }], { session });
        return existente;
      });
      if (item) await removerSeSemReferencia(item.logo_path, { diretorio: pastaUploads, dentroDaSecao: true })
        .catch(erro => console.error('Não foi possível limpar a imagem do Hall removida:', erro.message));
      return item;
    });
    if (!removido) return res.status(404).json({ message: 'Campeão não encontrado.' });
    res.json({ message: 'Deletado com sucesso.' });
  } catch (error) {
    console.error('Falha ao excluir campeão do Hall:', error);
    res.status(500).json({ message: 'Não foi possível excluir o campeão agora. Tente novamente.' });
  }
};
