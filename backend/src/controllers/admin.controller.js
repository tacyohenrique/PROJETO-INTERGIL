// Arquivo: InterDoZero/src/controllers/admin.controller.js
// VERSÃO 3.3 - CORREÇÃO PATH MOMENTOS

const mongoose = require('mongoose');
const { basename } = require('node:path');
const { rename } = require('node:fs/promises');
const editais = require('../config/edital-geral');
const Sala = require('../models/sala.model');
const LogAcao = require('../models/logAcao.model');
const Inscricao = require('../models/inscricao.model');
const Aluno = require('../models/aluno.model');
const Momento = require('../models/momento.model');
const { chaveTurma } = require('../edicao/regras');
const { Controle } = require('../edicao/iniciar');
const { removerSeSemReferencia, serializarComImagem } = require('../edicao/auditoria-imagens');
const pastaUploads = require('node:path').join(__dirname, '../../uploads');
const { LIMITE, normalizarBusca, decodificarCursor, filtroDeLogs, cursorDeLog } = require('../edicao/consulta-logs');

class RegraSala extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function falhaDeSala(res, erro, mensagem) {
  if (erro instanceof RegraSala) return res.status(erro.status).json({ message: erro.message });
  return res.status(500).json({ message: mensagem, error: erro.message });
}

// A mesma linha é escrita pela importação e pelas inscrições antes de ler as turmas.
// Uma segunda instância também entra em conflito e refaz a transação com um snapshot atual.
function alterarSala(operacao) {
  return mongoose.connection.transaction(async session => {
    const controle = await Controle.updateOne({ _id: 'vagas' }, { $inc: { versao: 1 } }, { session });
    if (controle.matchedCount !== 1) throw new Error('Controle da edição não inicializado.');
    return operacao(session);
  });
}

async function turmaOcupada(turma, id, session) {
  const codigo = chaveTurma(turma);
  const salas = await Sala.find(id ? { _id: { $ne: id } } : {}).select('turma').session(session).lean();
  return salas.some(sala => chaveTurma(sala.turma) === codigo);
}

async function temAlunos(turma, session) {
  const turmas = await Aluno.distinct('turma', { ativo: { $ne: false } }).session(session);
  return turmas.some(ativa => chaveTurma(ativa) === chaveTurma(turma));
}

const getAutorLog = (req) => {
  const nomeAutor = req.user.nome || 'Usuário Desconhecido';
  const roleAutor = req.user.role || 'desconhecido';
  let roleFormatada = (roleAutor === 'gestao') ? 'Gestão' : 'Monitor';
  return `${roleFormatada}: ${nomeAutor}`;
};

// --- GET SALAS (OK) ---
const getSalasAdmin = async (req, res) => {
  try {
    const salas = await Sala.find().select('-movimentosPontuacao').sort({ turma: 1 });
    res.status(200).json(salas);
  } catch (error) {
    res.status(500).json({ message: 'Erro ao buscar salas.', error: error.message });
  }
};

// --- CREATE SALA (OK) ---
const createSala = async (req, res) => {
  try {
    const { nome, logo_url, turma, instagram } = req.body;
    if (!nome || !turma) {
      return res.status(400).json({ message: 'Nome e Turma são obrigatórios.' });
    }
    const salaSalva = await serializarComImagem(() => alterarSala(async session => {
      if (await turmaOcupada(turma, null, session)) throw new RegraSala(409, 'Já existe uma sala para essa turma.');
      const [criada] = await Sala.create([{
        nome,
        logo_url: logo_url || '/images/armoriar.webp',
        turma,
        instagram: instagram || '#',
        pontos: 0
      }], { session });
      await LogAcao.create([{
        autor: getAutorLog(req),
        acao: `Criou a sala: ${criada.nome} (Turma: ${criada.turma})`
      }], { session });
      return criada;
    }));
    res.status(201).json(salaSalva);
  } catch (error) {
    falhaDeSala(res, error, 'Erro ao criar sala.');
  }
};

// --- UPDATE SALA (OK) ---
const updateSala = async (req, res) => {
  try {
    const { id } = req.params;
    const { nome, logo_url, turma, instagram } = req.body;
    const salaAtualizada = await serializarComImagem(async () => {
      const { sala, logoAnterior } = await alterarSala(async session => {
        const atual = await Sala.findById(id).session(session);
        if (!atual) throw new RegraSala(404, 'Sala não encontrada.');
        if (turma && turma !== atual.turma) {
          if (await turmaOcupada(turma, id, session)) throw new RegraSala(409, 'Já existe uma sala para essa turma.');
          if (await temAlunos(atual.turma, session)) throw new RegraSala(409, 'Mova os alunos pela importação antes de trocar o código da turma.');
        }
        const anterior = atual.logo_url;
        atual.nome = nome || atual.nome;
        atual.logo_url = logo_url || atual.logo_url;
        atual.turma = turma || atual.turma;
        atual.instagram = instagram || atual.instagram;
        await atual.save({ session });
        await LogAcao.create([{
          autor: getAutorLog(req),
          acao: `Editou os dados da sala: ${atual.nome}`
        }], { session });
        return { sala: atual, logoAnterior: anterior };
      });
      if (logoAnterior !== sala.logo_url)
        await removerSeSemReferencia(logoAnterior, { diretorio: pastaUploads, dentroDaSecao: true }).catch(erro => console.error('Não foi possível limpar a logo substituída:', erro.message));
      return sala;
    });
    res.status(200).json(salaAtualizada);
  } catch (error) {
    falhaDeSala(res, error, 'Erro ao atualizar sala.');
  }
};

// --- DELETE SALA (OK) ---
const deleteSala = async (req, res) => {
  try {
    const { id } = req.params;
    await serializarComImagem(async () => {
      const logo = await alterarSala(async session => {
        const sala = await Sala.findById(id).session(session);
        if (!sala) throw new RegraSala(404, 'Sala não encontrada.');
        if (await temAlunos(sala.turma, session)) throw new RegraSala(409, 'Esta sala ainda tem alunos ativos.');
        const removida = await Sala.deleteOne({ _id: sala._id, pontos: { $in: [0, null] }, 'movimentosPontuacao.0': { $exists: false } }, { session });
        if (!removida.deletedCount) throw new RegraSala(409, 'Esta sala tem lançamentos de pontuação registrados.');
        await LogAcao.create([{
          autor: getAutorLog(req),
          acao: `Apagou a sala: ${sala.nome}`
        }], { session });
        return sala.logo_url;
      });
      await removerSeSemReferencia(logo, { diretorio: pastaUploads, dentroDaSecao: true })
        .catch(erro => console.error('Não foi possível limpar a logo removida:', erro.message));
    });
    res.status(200).json({ message: 'Sala apagada com sucesso.' });
  } catch (error) {
    falhaDeSala(res, error, 'Erro ao apagar sala.');
  }
};

// --- GET LOGS (OK) ---
const getLogs = async (req, res) => {
    try {
      const { busca, cursor: cursorTexto } = req.query || {};
      const entrada = normalizarBusca(busca);
      if (entrada.erro) return res.status(400).json({ message: entrada.erro });
      const pagina = decodificarCursor(cursorTexto);
      if (pagina.erro) return res.status(400).json({ message: pagina.erro });

      const encontrados = await LogAcao.find(filtroDeLogs(entrada.busca, pagina.cursor))
        .select('_id timestamp autor acao')
        .sort({ timestamp: -1, _id: -1 })
        .limit(LIMITE + 1)
        .lean();
      const temMais = encontrados.length > LIMITE;
      const itens = temMais ? encontrados.slice(0, LIMITE) : encontrados;
      res.set('Cache-Control', 'no-store').status(200).json({
        itens,
        proximoCursor: temMais ? cursorDeLog(itens[itens.length - 1]) : null
      });
    } catch (error) {
      console.error('Falha ao buscar histórico de ações:', error);
      res.status(500).json({ message: 'Não foi possível carregar o histórico agora. Tente novamente.' });
    }
  };

// --- GET ALL INSCRICOES (OK) ---
const getAllInscricoes = async (req, res) => {
  try {
    const inscricoes = await Inscricao.find({})
      .populate('aluno', 'nome turma n_inscricao')
      .sort({ 'aluno.nome': 1 }); 
    if (!inscricoes) return res.status(404).json({ message: "Nenhuma inscrição encontrada." });
    res.json(inscricoes);
  } catch (error) {
    console.error("Erro ao buscar todas as inscrições:", error);
    res.status(500).json({ message: "Erro no servidor ao buscar inscrições." });
  }
};

const uploadEdital = (destino, titulo) => async (req, res) => {
  if (!req.file || req.file.mimetype !== 'application/pdf') {
    return res.status(400).json({ message: 'Envie um PDF.' });
  }
  try {
    await rename(req.file.path, destino);
    await LogAcao.create({ autor: getAutorLog(req), acao: `Publicou ${titulo}` });
    res.json({ message: 'Edital enviado com sucesso.', filePath: '/arquivos/' + basename(destino) });
  } catch (erro) {
    console.error('Erro ao publicar edital:', erro);
    res.status(500).json({ message: 'Não foi possível publicar o edital.' });
  }
};

const uploadEditalGeral = uploadEdital(editais.geral, 'o edital geral');
const uploadEditalWo = uploadEdital(editais.wo, 'o edital geral de W.O.');

// --- GET MOMENTOS ---
const getAllMomentosAdmin = async (req, res) => {
  try {
    const momentos = await Momento.find({ url: { $type: 'string' } }).sort({ ordem: 1 });
    res.json(momentos);
  } catch (error) {
    res.status(500).json({ message: 'Erro ao buscar momentos.' });
  }
};

/// --- POST MOMENTOS (CORRIGIDO) ---
const createMomento = async (req, res) => {
  try {
    const { titulo, ordem } = req.body;
    
    if (!req.file) {
      return res.status(400).json({ message: 'É obrigatório enviar um arquivo (Foto ou Vídeo).' });
    }

    if (!titulo) {
      return res.status(400).json({ message: 'Título é obrigatório.' });
    }
    
    // === CORREÇÃO AQUI ===
    // Salva como /arquivos/nome-do-arquivo para o front ler certo
    const urlArquivo = `/arquivos/${req.file.filename}`; 

    const novoMomento = await Momento.create({ 
      titulo, 
      url: urlArquivo, 
      tipo: req.file.mimetype.startsWith('video/') ? 'video' : 'foto',
      ordem 
    });
    
    await LogAcao.create({
      autor: getAutorLog(req),
      acao: `Criou um novo Momento (Upload): ${novoMomento.titulo}`
    });
    
    res.status(201).json(novoMomento);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erro ao criar momento.', error: error.message });
  }
};

// --- DELETE MOMENTO ---
const deleteMomento = async (req, res) => {
  try {
    const { id } = req.params;
    const momento = await Momento.findOne({ _id: id, url: { $type: 'string' } });
    if (!momento) {
      return res.status(404).json({ message: 'Momento não encontrado.' });
    }
    
    await serializarComImagem(async () => {
      await momento.deleteOne();
      await removerSeSemReferencia(momento.url, { diretorio: pastaUploads, dentroDaSecao: true })
        .catch(erro => console.error('Não foi possível limpar o arquivo do Momento:', erro.message));
    });
    
    await LogAcao.create({
      autor: getAutorLog(req),
      acao: `Deletou o Momento: ${momento.titulo}`
    });
    
    res.status(200).json({ message: 'Momento deletado com sucesso.' });
  } catch (error) {
    res.status(500).json({ message: 'Erro ao deletar momento.' });
  }
};


module.exports = {
  getSalasAdmin,
  createSala,
  updateSala,
  deleteSala,
  getAllInscricoes,
  getLogs,
  uploadEditalGeral,
  uploadEditalWo,
  getAllMomentosAdmin,
  createMomento,
  deleteMomento
};
