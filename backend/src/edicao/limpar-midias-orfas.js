const fs = require('node:fs/promises');
const path = require('node:path');

const idadeMinimaMs = 24 * 60 * 60 * 1_000;

async function limparMidiasOrfas({ diretorio, existeReferencia, agora = Date.now(), idade = idadeMinimaMs }) {
  const removidas = [];
  for (const nome of await fs.readdir(diretorio)) {
    if (!/^[a-f0-9]{24}$/.test(nome)) continue;
    const arquivo = path.join(diretorio, nome);
    const info = await fs.lstat(arquivo).catch(falha => {
      if (falha.code !== 'ENOENT') throw falha;
      return null;
    });
    if (!info?.isDirectory() || agora - info.mtimeMs < idade || await existeReferencia(nome)) continue;
    try {
      await fs.rm(arquivo, { recursive: true, force: true });
      removidas.push(nome);
    } catch (falha) {
      console.error('Não foi possível limpar mídia órfã:', nome, falha.code || falha.name);
    }
  }
  return removidas;
}

module.exports = { limparMidiasOrfas, idadeMinimaMs };
