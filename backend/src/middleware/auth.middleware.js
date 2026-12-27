// Arquivo: InterDoZero/src/middleware/auth.middleware.js

const jwt = require('jsonwebtoken');
const Aluno = require('../models/aluno.model');
const Gestao = require('../models/gestao.model');
const { seloDaSenha } = require('../edicao/selo-sessao');

// A conta precisa existir, estar ativa e ter a mesma senha de quando a sessão começou.
async function contaValida(dados) {
  if (dados.role === 'aluno') return dados.versaoAcesso != null && Boolean(await Aluno.exists({
    _id: dados.id, versaoAcesso: dados.versaoAcesso, ativo: { $ne: false }, senhaHash: { $type: 'string' }
  }));
  if (dados.role === 'gestao') {
    const conta = await Gestao.findOne({ _id: dados.id, ativo: { $ne: false } }).select('senha').lean();
    return Boolean(conta) && dados.selo === seloDaSenha(conta.senha);
  }
  return true; // A conta do monitor é conferida em escopoMonitor.
}

// Middleware 1: Apenas checa se o token é válido
const protect = async (req, res, next) => {
  const token = req.get('authorization')?.match(/^Bearer (.+)$/)?.[1];
  if (!token) return res.status(401).json({ message: 'Entre para continuar.' });
  try {
    const dados = jwt.verify(token, process.env.JWT_SECRET);
    if (dados.aud || !['aluno','gestao','monitor'].includes(dados.role)) throw new Error();
    if (!await contaValida(dados)) throw new Error();
    req.user = dados;
  } catch { return res.status(401).json({ message: 'Sessão expirada. Entre novamente.' }); }
  next();
};

// Middleware 2: Checa se é Admin (Gestão)
const isAdmin = (req, res, next) => {
  if (req.user && req.user.role === 'gestao') {
    next(); // É admin, pode passar
  } else {
    res.status(403).json({ message: 'Acesso negado. Requer privilégios de Gestão.' });
  }
};

// Middleware 3: Checa se é Monitor
const isMonitor = (req, res, next) => {
    if (req.user && req.user.role === 'monitor') {
      next(); // É monitor, pode passar
    } else {
      res.status(403).json({ message: 'Acesso negado. Requer privilégios de Monitor.' });
    }
  };

module.exports = { protect, isAdmin, isMonitor };