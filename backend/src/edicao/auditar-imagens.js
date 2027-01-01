// Simula por padrão. A aplicação exige backup, janela sem gravações e confirmação da contagem.
const fs = require('node:fs/promises');
const path = require('node:path');
const mongoose = require('mongoose');
const conectarDB = require('../config/db');
const { analisarArquivos, coletarReferencias, diasDeProtecao, obterModelosDeImagem, removerSeSemReferencia } = require('./auditoria-imagens');

const pastaUploads = path.join(__dirname, '../../uploads');
const aplicar = process.argv.includes('--aplicar');
const argumentoConfirmacao = process.argv.find(item => item.startsWith('--confirmar='));
const confirmacao = argumentoConfirmacao ? Number(argumentoConfirmacao.split('=')[1]) : null;

async function documentosComImagens() {
  return (await Promise.all(obterModelosDeImagem().map(({ modelo, campos }) =>
    modelo.find({}, campos.join(' ')).lean()))).flat();
}

async function listarArquivos() {
  const entradas = await fs.readdir(pastaUploads, { withFileTypes: true });
  const arquivos = await Promise.all(entradas.filter(entrada => entrada.isFile()).map(async entrada => {
    const info = await fs.stat(path.join(pastaUploads, entrada.name));
    return { nome: entrada.name, tipo: 'arquivo', modificadoEm: info.mtimeMs };
  }));
  return arquivos;
}

async function executar() {
  if (aplicar && (!Number.isSafeInteger(confirmacao) || confirmacao < 1 || process.env.INTERGIL_IMAGENS_SEM_ESCRITA !== '1')) {
    throw new Error('Para remover arquivos, use --aplicar --confirmar=<quantidade> e confirme a janela sem gravações com INTERGIL_IMAGENS_SEM_ESCRITA=1.');
  }
  await conectarDB({ dbName: 'intergil2026', serverSelectionTimeoutMS: 5000 });
  try {
    const referencias = coletarReferencias(await documentosComImagens());
    const candidatos = analisarArquivos(await listarArquivos(), referencias);
    console.log(`Candidatos antigos sem referência: ${candidatos.length}`);
    console.log(`Proteção aplicada: arquivos com menos de ${diasDeProtecao} dias ficam fora da lista.`);
    candidatos.forEach(nome => console.log(`- ${nome}`));
    if (!aplicar) {
      console.log('Simulação: nenhum arquivo foi alterado.');
      return;
    }
    if (confirmacao !== candidatos.length) throw new Error('A quantidade mudou ou a confirmação não corresponde. Rode a simulação novamente.');
    let removidos = 0;
    for (const nome of candidatos) {
      const referenciasAtuais = coletarReferencias(await documentosComImagens());
      if (referenciasAtuais.has(nome)) {
        console.log(`Preservado ${nome}: agora há uma referência.`);
        continue;
      }
      if (await removerSeSemReferencia(`/arquivos/${nome}`, { diretorio: pastaUploads })) removidos += 1;
      else console.log(`Preservado ${nome}: foi referenciado durante a conferência.`);
    }
    console.log(`Removidos ${removidos} arquivos sem referência após nova conferência.`);
  } finally {
    await mongoose.disconnect();
  }
}

executar().catch(erro => {
  console.error(`Auditoria interrompida: ${erro.message}`);
  process.exitCode = 1;
});
