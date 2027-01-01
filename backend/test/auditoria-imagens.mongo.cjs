const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const path = require('node:path');

const backendRoot = process.env.INTERGIL_BACKEND_ROOT || process.cwd();
const mongoose = require(path.join(backendRoot, 'node_modules/mongoose'));
const Sala = require(path.join(backendRoot, 'src/models/sala.model'));
const { removerSeSemReferencia } = require(path.join(backendRoot, 'src/edicao/auditoria-imagens'));

async function main() {
  if (!process.env.MONGO_URI) throw new Error('MONGO_URI é obrigatório para este teste isolado');
  const dbName = `test_logo_refs_${randomUUID().replaceAll('-', '')}`;
  await mongoose.connect(process.env.MONGO_URI, { dbName });
  try {
    await Sala.init();
    const referencias = [
      { caminho: 'api/arquivos', sufixo: '?rev=2' },
      { caminho: 'uploads', sufixo: '#logo-principal' }
    ];
    for (const [index, item] of referencias.entries()) {
      const nome = `${randomUUID()}.jpg`;
      await Sala.create({
        nome: `Referência ${index + 1}`,
        turma: `mongo-${randomUUID()}`,
        logo_url: `/${item.caminho}/${nome}${item.sufixo}`
      });
      const removidos = [];
      const resultado = await removerSeSemReferencia(`/arquivos/${nome}`, {
        modelos: [{ modelo: Sala, campos: ['logo_url'] }],
        diretorio: '/tmp/uploads-fixture',
        remover: async arquivo => removidos.push(arquivo)
      });
      assert.equal(resultado, false, `Mongo deve reconhecer referência com ${item.sufixo}`);
      assert.deepEqual(removidos, []);
    }
    console.log('Mongo preservou referências com query e fragmento.');
  } finally {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
