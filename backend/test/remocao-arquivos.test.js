const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { comRemocaoRecuperavel, criarCoordenador } = require('../src/edicao/remocao-arquivos');
const { limparMidiasOrfas } = require('../src/edicao/limpar-midias-orfas');

test('restaura todos os arquivos se a confirmação no banco falha', async () => {
  const pasta = await fs.mkdtemp(path.join(os.tmpdir(), 'intergil-remocao-'));
  const arquivo = path.join(pasta, 'midia');
  const entrada = path.join(pasta, 'entrada');
  await fs.mkdir(arquivo);
  await fs.writeFile(path.join(arquivo, 'foto.webp'), 'sintetico');
  await fs.writeFile(entrada, 'sintetico');
  try {
    await assert.rejects(comRemocaoRecuperavel([arquivo, entrada], async () => { throw new Error('falha simulada'); }), /falha simulada/);
    assert.equal(await fs.readFile(path.join(arquivo, 'foto.webp'), 'utf8'), 'sintetico');
    assert.equal(await fs.readFile(entrada, 'utf8'), 'sintetico');
    assert.deepEqual((await fs.readdir(pasta)).sort(), ['entrada', 'midia']);
  } finally { await fs.rm(pasta, { recursive: true, force: true }); }
});

test('apaga os arquivos somente depois da confirmação', async () => {
  const pasta = await fs.mkdtemp(path.join(os.tmpdir(), 'intergil-remocao-'));
  const arquivo = path.join(pasta, 'midia');
  await fs.writeFile(arquivo, 'sintetico');
  try {
    const valor = await comRemocaoRecuperavel([arquivo], async () => 'confirmado');
    assert.equal(valor, 'confirmado');
    assert.deepEqual(await fs.readdir(pasta), []);
  } finally { await fs.rm(pasta, { recursive: true, force: true }); }
});

test('coordena API e processador por lock no volume compartilhado', async () => {
  const pasta = await fs.mkdtemp(path.join(os.tmpdir(), 'intergil-lock-'));
  const coordenadorApi = criarCoordenador(pasta);
  const coordenadorWorker = criarCoordenador(pasta);
  let liberar;
  let registrarInicio;
  const bloqueio = new Promise(resolve => { liberar = resolve; });
  const inicio = new Promise(resolve => { registrarInicio = resolve; });
  const ordem = [];
  try {
    const processamento = coordenadorWorker.executarExclusivo(async () => {
      ordem.push('processador iniciou');
      registrarInicio();
      await bloqueio;
      ordem.push('processador terminou');
    }, Infinity);
    await inicio;
    const remocao = coordenadorApi.executarExclusivo(async () => { ordem.push('remoção executou'); });
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(ordem, ['processador iniciou']);
    liberar();
    await Promise.all([processamento, remocao]);
    assert.deepEqual(ordem, ['processador iniciou', 'processador terminou', 'remoção executou']);
  } finally { await fs.rm(pasta, { recursive: true, force: true }); }
});

test('recusa a remoção com conflito quando o processador mantém o lock', async () => {
  const pasta = await fs.mkdtemp(path.join(os.tmpdir(), 'intergil-lock-'));
  const coordenadorApi = criarCoordenador(pasta);
  const coordenadorWorker = criarCoordenador(pasta);
  let liberar;
  let registrarInicio;
  const bloqueio = new Promise(resolve => { liberar = resolve; });
  const inicio = new Promise(resolve => { registrarInicio = resolve; });
  try {
    const processamento = coordenadorWorker.executarExclusivo(async () => {
      registrarInicio();
      await bloqueio;
    }, Infinity);
    await inicio;
    await assert.rejects(
      coordenadorApi.executarExclusivo(async () => assert.fail('remoção não deveria executar'), 30),
      erro => erro.status === 409 && erro.code === 'EBUSY',
    );
    liberar();
    await processamento;
  } finally {
    liberar?.();
    await fs.rm(pasta, { recursive: true, force: true });
  }
});

test('coordena retomada de upload e limpeza obsoleta pelo lock compartilhado', async () => {
  const pasta = await fs.mkdtemp(path.join(os.tmpdir(), 'intergil-upload-lock-'));
  const coordenadorApi = criarCoordenador(pasta, 'limpeza-uploads.lock');
  const coordenadorWorker = criarCoordenador(pasta, 'limpeza-uploads.lock');
  let liberar;
  let registrarInicio;
  const bloqueio = new Promise(resolve => { liberar = resolve; });
  const inicio = new Promise(resolve => { registrarInicio = resolve; });
  const ordem = [];
  try {
    const retomar = coordenadorApi.executarExclusivo(async () => {
      ordem.push('trecho gravado');
      registrarInicio();
      await bloqueio;
    }, Infinity);
    await inicio;
    const limpeza = coordenadorWorker.executarExclusivo(async () => { ordem.push('limpeza conferiu'); }, Infinity);
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(ordem, ['trecho gravado']);
    liberar();
    await Promise.all([retomar, limpeza]);
    assert.deepEqual(ordem, ['trecho gravado', 'limpeza conferiu']);
  } finally {
    liberar?.();
    await fs.rm(pasta, { recursive: true, force: true });
  }
});

test('módulo do processador carrega sem iniciar conexões nem o loop', () => {
  const modulo = require.resolve('../src/edicao/processar-momentos');
  assert.doesNotThrow(() => execFileSync(process.execPath, ['-e', `require(${JSON.stringify(modulo)})`]));
});

test('limpa mídia órfã antiga sem tocar em mídia recente, referenciada ou fora do formato', async () => {
  const pasta = await fs.mkdtemp(path.join(os.tmpdir(), 'intergil-midias-orfas-'));
  const antiga = 'aaaaaaaaaaaaaaaaaaaaaaaa';
  const recente = 'bbbbbbbbbbbbbbbbbbbbbbbb';
  const referenciada = 'cccccccccccccccccccccccc';
  const invalida = 'not-a-media-id';
  const agora = Date.now();
  try {
    for (const nome of [antiga, recente, referenciada, invalida]) {
      const destino = path.join(pasta, nome);
      await fs.mkdir(destino);
      await fs.writeFile(path.join(destino, 'arquivo.webp'), 'sintetico');
    }
    const velho = new Date(agora - 48 * 60 * 60 * 1_000);
    const novo = new Date(agora - 60_000);
    await fs.utimes(path.join(pasta, antiga), velho, velho);
    await fs.utimes(path.join(pasta, referenciada), velho, velho);
    await fs.utimes(path.join(pasta, invalida), velho, velho);
    await fs.utimes(path.join(pasta, recente), novo, novo);

    const removidas = await limparMidiasOrfas({
      diretorio: pasta,
      agora,
      existeReferencia: id => id === referenciada
    });

    assert.deepEqual(removidas, [antiga]);
    assert.deepEqual((await fs.readdir(pasta)).sort(), [invalida, recente, referenciada].sort());
  } finally { await fs.rm(pasta, { recursive: true, force: true }); }
});
