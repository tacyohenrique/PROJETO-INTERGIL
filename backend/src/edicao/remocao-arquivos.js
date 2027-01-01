const fs = require('node:fs/promises');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { raiz } = require('../config/momentos');

function criarCoordenador(diretorio = raiz, nomeLock = 'processamento-momentos.lock') {
  let filaLocal = Promise.resolve();
  const lock = path.join(diretorio, '.locks', nomeLock);

  async function adquirir(timeoutMs = 30_000) {
    await fs.mkdir(path.dirname(lock), { recursive: true });
    const argumentos = ['--exclusive'];
    if (Number.isFinite(timeoutMs)) argumentos.push('--wait', String(Math.max(0, timeoutMs / 1_000)));
    argumentos.push(lock, 'sh', '-c', 'printf "LOCKED\\n"; cat');

    const processo = spawn('flock', argumentos, { stdio: ['pipe', 'pipe', 'pipe'] });
    let stderr = '';
    processo.stderr.setEncoding('utf8');
    processo.stderr.on('data', trecho => { stderr += trecho; });

    await new Promise((resolve, reject) => {
      let confirmado = false;
      let saida = '';
      const timeout = Number.isFinite(timeoutMs)
        ? setTimeout(() => encerrar(new Error('Tempo esgotado ao aguardar o processador de mídia.')), timeoutMs + 250)
        : null;
      const limpar = () => { if (timeout) clearTimeout(timeout); };
      const encerrar = erro => {
        if (confirmado) return;
        limpar();
        processo.kill();
        reject(Object.assign(erro, { code: erro.code || 'EBUSY', status: erro.status || 409 }));
      };

      processo.stdout.setEncoding('utf8');
      processo.stdout.on('data', trecho => {
        saida += trecho;
        if (!confirmado && saida.includes('LOCKED\n')) {
          confirmado = true;
          limpar();
          resolve();
        }
      });
      processo.once('error', erro => {
        if (!confirmado) encerrar(Object.assign(new Error(`Não foi possível iniciar flock: ${erro.message}`), { cause: erro }));
      });
      processo.once('exit', codigo => {
        if (!confirmado) {
          const detalhe = stderr.trim();
          encerrar(new Error(detalhe || (codigo === 1
            ? 'O processador de mídia está ocupado. Tente novamente.'
            : `flock terminou antes de adquirir o lock (código ${codigo}).`)));
        }
      });
    });

    return () => new Promise((resolve, reject) => {
      processo.once('error', reject);
      processo.once('exit', () => resolve());
      processo.stdin.end();
    });
  }

  async function executarExclusivo(operacao, timeoutMs = 30_000) {
    const anterior = filaLocal;
    let liberarLocal;
    filaLocal = new Promise(resolve => { liberarLocal = resolve; });
    await anterior.catch(() => {});
    let liberarCompartilhado;
    try {
      liberarCompartilhado = await adquirir(timeoutMs);
      return await operacao();
    } finally {
      await liberarCompartilhado?.();
      liberarLocal();
    }
  }

  return { executarExclusivo };
}

const coordenador = criarCoordenador();
const executarExclusivo = coordenador.executarExclusivo;

function comRemocaoRecuperavel(caminhos, confirmar) {
  return executarExclusivo(async () => {
    const resultado = await confirmar();
    const limpezas = await Promise.allSettled(caminhos.filter(Boolean).map(arquivo => fs.rm(arquivo, { recursive: true, force: true })));
    for (const limpeza of limpezas) {
      if (limpeza.status === 'rejected') console.error('Arquivo sem referência requer limpeza:', limpeza.reason.code || limpeza.reason.name);
    }
    return resultado;
  }, 1_000);
}

module.exports = { comRemocaoRecuperavel, executarExclusivo, criarCoordenador };
