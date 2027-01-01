const fs = require('node:fs/promises');

async function descartarUpload(arquivo, remover = fs.rm) {
  if (typeof arquivo?.path !== 'string' || !arquivo.path) return false;
  await remover(arquivo.path, { force: true });
  return true;
}

async function salvarComUpload(arquivo, salvar, remover = fs.rm) {
  try {
    return await salvar();
  } catch (erro) {
    await descartarUpload(arquivo, remover).catch(() => {});
    throw erro;
  }
}

module.exports = { descartarUpload, salvarComUpload };
