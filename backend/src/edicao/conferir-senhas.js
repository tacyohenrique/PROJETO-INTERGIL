// Executar dentro do contêiner. Recebe pela entrada senhas que já apareceram em arquivos antigos, uma por linha,
// e diz quais contas ainda usam alguma delas. Não mostra a senha nem altera contas.
const { readFileSync } = require('node:fs');
const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const connectDB = require('../config/db');
const Aluno = require('../models/aluno.model');
const Gestao = require('../models/gestao.model');
const Monitor = require('../models/monitor.model');

(async () => {
  const senhas = [...new Set(readFileSync(0, 'utf8').split(/\r?\n/).filter(Boolean))];
  if (!senhas.length) throw new Error('Informe as senhas pela entrada padrão, uma por linha.');
  await connectDB({ dbName: 'intergil2026' });
  const [gestao, monitores, alunos] = await Promise.all([
    Gestao.find().select('nome senha').lean(),
    Monitor.find({ senha: { $type: 'string' } }).select('matricula senha').lean(),
    Aluno.find({ senhaHash: { $type: 'string' } }).select('+senhaHash n_inscricao').lean()
  ]);
  const contas = [...gestao.map(c => ['gestão', c.nome, c.senha]), ...monitores.map(c => ['monitoria', c.matricula, c.senha]),
    ...alunos.map(c => ['aluno', c.n_inscricao, c.senhaHash])];
  let encontradas = 0;
  for (const [tipo, login, hash] of contas) {
    for (const senha of senhas) {
      if (senha !== hash && !await bcrypt.compare(senha, hash)) continue;
      encontradas++;
      console.log(`Trocar a senha: ${tipo} ${login}`);
      break;
    }
  }
  console.log(`${contas.length} contas conferidas, ${encontradas} com senha antiga.`);
  if (encontradas) process.exitCode = 2;
})().catch(erro => { console.error(erro.message); process.exitCode = 1; }).finally(() => mongoose.disconnect());
