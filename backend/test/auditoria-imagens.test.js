const test = require('node:test');
const assert = require('node:assert/strict');
const { analisarArquivos, coletarReferencias, nomeUpload, removerSeSemReferencia } = require('../src/edicao/auditoria-imagens');

const uuid = '01234567-89ab-cdef-0123-456789abcdef';

test('reconhece somente URLs locais de upload com nome gerado pelo Multer', () => {
  assert.equal(nomeUpload(`/arquivos/${uuid}.jpg`), `${uuid}.jpg`);
  assert.equal(nomeUpload(`/uploads/${uuid}.webp`), `${uuid}.webp`);
  assert.equal(nomeUpload(`/api/arquivos/${uuid}.png`), `${uuid}.png`);
  assert.equal(nomeUpload(`/api/uploads/${uuid}.gif`), `${uuid}.gif`);
  assert.equal(nomeUpload('/uploads/logo-anterior.jpeg'), 'logo-anterior.jpeg');
  assert.equal(nomeUpload('/images/armoriar.png'), null);
  assert.equal(nomeUpload(`/arquivos/../${uuid}.png`), null);
  assert.equal(nomeUpload(`/arquivos/${uuid}.jpg?x=1`), `${uuid}.jpg`);
  assert.equal(nomeUpload(`/api/uploads/${uuid}.webm#preview`), `${uuid}.webm`);
  assert.equal(nomeUpload(`/api/uploads/${uuid}.jpg#preview`), `${uuid}.jpg`);
  assert.equal(nomeUpload(`/api/uploads/${uuid}.webm?v=3`), `${uuid}.webm`);
});

test('limpa a imagem antiga só quando nenhuma coleção mantém o caminho', async () => {
  const apagados = [];
  const modelos = [
    { modelo: { exists: async filtro => filtro.logo_url?.$in?.some(valor => valor instanceof RegExp ? valor.test(`/api/arquivos/${uuid}.jpg`) : valor === `/api/arquivos/${uuid}.jpg`) ? { _id: 'sala' } : null }, campos: ['logo_url'] },
    { modelo: { exists: async () => null }, campos: ['url'] }
  ];
  assert.equal(await removerSeSemReferencia(`/arquivos/${uuid}.jpg`, {
    modelos, diretorio: '/tmp/uploads-fixture', remover: async arquivo => apagados.push(arquivo)
  }), false);
  assert.deepEqual(apagados, []);

  const semReferencias = [{ modelo: { exists: async () => null }, campos: ['logo_url', 'url'] }];
  assert.equal(await removerSeSemReferencia(`/uploads/${uuid}.jpg`, {
    modelos: semReferencias, diretorio: '/tmp/uploads-fixture', remover: async arquivo => apagados.push(arquivo)
  }), true);
  assert.deepEqual(apagados, [`/tmp/uploads-fixture/${uuid}.jpg`]);
});

test('preserva imagem referenciada por URL local com query ou fragmento', async t => {
  for (const referencia of [
    `/api/arquivos/${uuid}.jpg?rev=2`,
    `/uploads/${uuid}.jpg#logo-principal`
  ]) {
    await t.test(referencia, async () => {
      const apagados = [];
      const modelo = {
        exists: async filtro => {
          const valores = filtro.logo_url.$in;
          const encontra = valor => valor instanceof RegExp ? valor.test(referencia) : valor === referencia;
          return valores.some(encontra) ? { _id: 'outra-referencia' } : null;
        }
      };
      const resultado = await removerSeSemReferencia(`/arquivos/${uuid}.jpg`, {
        modelos: [{ modelo, campos: ['logo_url'] }],
        diretorio: '/tmp/uploads-fixture',
        remover: async arquivo => apagados.push(arquivo)
      });
      assert.equal(resultado, false);
      assert.deepEqual(apagados, []);
    });
  }
});

test('não confunde uma URL com nome de arquivo diferente', async () => {
  const referencia = `/api/arquivos/${uuid}.jpg-backup?rev=2`;
  const apagados = [];
  const modelo = {
    exists: async filtro => filtro.logo_url.$in.some(valor => valor instanceof RegExp && valor.test(referencia)) ? { _id: 'outra-imagem' } : null
  };
  const resultado = await removerSeSemReferencia(`/arquivos/${uuid}.jpg`, {
    modelos: [{ modelo, campos: ['logo_url'] }],
    diretorio: '/tmp/uploads-fixture',
    remover: async arquivo => apagados.push(arquivo)
  });
  assert.equal(resultado, true);
  assert.deepEqual(apagados, [`/tmp/uploads-fixture/${uuid}.jpg`]);
});

test('coleta referências de todas as áreas que exibem imagens enviadas', () => {
  const referencias = coletarReferencias([
    { logo_url: `/arquivos/${uuid}.jpg` }, { imgDetalhe: `/uploads/${uuid}.webp` },
    { logoUrl: `/arquivos/${uuid}.png`, headerLogoUrl: `/arquivos/${uuid}.gif` },
    { logo_path: `/uploads/${uuid}.jpeg`, imgCarrossel: `/arquivos/${uuid}.jpg`, imageUrl: `/arquivos/${uuid}.png`, url: `/arquivos/${uuid}.gif` }
  ]);
  assert.deepEqual([...referencias].sort(), [`${uuid}.gif`, `${uuid}.jpg`, `${uuid}.jpeg`, `${uuid}.png`, `${uuid}.webp`].sort());
});

test('lista somente imagens antigas, locais e sem referência; preserva arquivo novo, em uso, symlink e PDF', () => {
  const agora = 40 * 24 * 60 * 60 * 1000;
  const dia = 24 * 60 * 60 * 1000;
  const usados = new Set([`${uuid}.jpg`]);
  const candidatos = analisarArquivos([
    { nome: `${uuid}.jpg`, tipo: 'arquivo', modificadoEm: agora - 40 * dia },
    { nome: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.png', tipo: 'arquivo', modificadoEm: agora - 40 * dia },
    { nome: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb.webp', tipo: 'arquivo', modificadoEm: agora - 2 * dia },
    { nome: 'cccccccc-cccc-cccc-cccc-cccccccccccc.pdf', tipo: 'arquivo', modificadoEm: agora - 40 * dia },
    { nome: 'dddddddd-dddd-dddd-dddd-dddddddddddd.gif', tipo: 'symlink', modificadoEm: agora - 40 * dia }
  ], usados, agora);
  assert.deepEqual(candidatos, ['aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.png']);
});

test('serializa gravações de referência e limpeza no processo', async () => {
  const { serializarComImagem } = require('../src/edicao/auditoria-imagens');
  const ordem = [];
  let referenciaCriada = false;
  await Promise.all([
    serializarComImagem(async () => {
      await new Promise(resolve => setTimeout(resolve, 5));
      referenciaCriada = true;
      ordem.push('gravação');
    }),
    serializarComImagem(async () => {
      assert.equal(referenciaCriada, true);
      ordem.push('limpeza');
    })
  ]);
  assert.deepEqual(ordem, ['gravação', 'limpeza']);
});
