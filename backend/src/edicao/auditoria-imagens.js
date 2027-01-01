const path = require('node:path');
const fs = require('node:fs/promises');

const extensoesImagem = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.mp4', '.webm']);
const diasDeProtecao = 30;
let filaDeImagens = Promise.resolve();

function serializarComImagem(operacao) {
  const resultado = filaDeImagens.then(operacao, operacao);
  filaDeImagens = resultado.catch(() => {});
  return resultado;
}

function obterModelosDeImagem() {
  return [
    { modelo: require('../models/config.model'), campos: ['logoUrl', 'headerLogoUrl'] },
    { modelo: require('../models/sala.model'), campos: ['logo_url'] },
    { modelo: require('../models/hall.model'), campos: ['logo_path'] },
    { modelo: require('../models/modalidade.model'), campos: ['imgCarrossel', 'imgDetalhe', 'imageUrl'] },
    { modelo: require('../models/momento.model'), campos: ['url'] }
  ];
}

function nomeUpload(url) {
  if (typeof url !== 'string') return null;
  const caminho = url.split(/[?#]/, 1)[0];
  const correspondencia = /^\/(?:api\/)?(?:arquivos|uploads)\/([^/?#]+)$/i.exec(caminho);
  const nome = correspondencia?.[1];
  if (!nome || nome === '.' || nome === '..' || path.basename(nome) !== nome || !extensoesImagem.has(path.extname(nome).toLowerCase())) return null;
  return nome;
}

function urlsUpload(nome) {
  return [`/arquivos/${nome}`, `/uploads/${nome}`, `/api/arquivos/${nome}`, `/api/uploads/${nome}`];
}

function padroesUrlUpload(nome) {
  return urlsUpload(nome).map(url => {
    const escapada = url.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`^${escapada}(?:[?#][\\s\\S]*)?$`, 'i');
  });
}

function coletarReferencias(documentos) {
  const referencias = new Set();
  const campos = ['logo_url', 'logo_path', 'logoUrl', 'headerLogoUrl', 'imgCarrossel', 'imgDetalhe', 'imageUrl', 'url'];
  for (const documento of documentos) {
    for (const campo of campos) {
      const nome = nomeUpload(documento?.[campo]);
      if (nome) referencias.add(nome);
    }
  }
  return referencias;
}

function analisarArquivos(arquivos, referencias, agora = Date.now(), dias = diasDeProtecao) {
  const idadeMinimaMs = dias * 24 * 60 * 60 * 1000;
  return arquivos
    .filter(arquivo => arquivo?.tipo === 'arquivo' && extensoesImagem.has(path.extname(arquivo.nome).toLowerCase()))
    .map(arquivo => ({ nome: arquivo.nome, emUso: referencias.has(arquivo.nome), protegidoPorIdade: agora - arquivo.modificadoEm < idadeMinimaMs }))
    .filter(arquivo => !arquivo.emUso && !arquivo.protegidoPorIdade)
    .map(({ nome }) => nome)
    .sort();
}

async function removerSeSemReferencia(url, { modelos, diretorio, remover = fs.rm, dentroDaSecao = false } = {}) {
  const nome = nomeUpload(url);
  if (!nome || !diretorio) return false;
  const limpar = async () => {
    for (const { modelo, campos } of modelos || obterModelosDeImagem()) {
      for (const campo of campos) {
        if (await modelo.exists({ [campo]: { $in: padroesUrlUpload(nome) } })) return false;
      }
    }
    await remover(path.join(diretorio, nome), { force: true });
    return true;
  };
  return dentroDaSecao ? limpar() : serializarComImagem(limpar);
}

module.exports = { analisarArquivos, coletarReferencias, diasDeProtecao, nomeUpload, obterModelosDeImagem, removerSeSemReferencia, serializarComImagem, urlsUpload };
