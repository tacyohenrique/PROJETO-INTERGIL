function validarMatricula(valor) {
  const matricula = String(valor || '').trim();
  if (!/^\d+$/.test(matricula)) throw new Error('Informe a matrícula legada por MONITOR_RESPONSAVEL_DOCUMENTOS_MATRICULA.');
  return matricula;
}

async function migrarResponsavelDocumentos(Monitor, valor, aplicar = false) {
  const matricula = validarMatricula(valor);
  const monitor = await Monitor.findOne({ matricula }).lean();
  if (!monitor) return { status: 'not-found' };
  if (monitor.responsavelDocumentos === false) return { status: 'already-migrated' };
  if (!aplicar) return { status: 'dry-run' };
  const filtro = { _id: monitor._id, matricula };
  if (Object.prototype.hasOwnProperty.call(monitor, 'responsavelDocumentos')) {
    filtro.responsavelDocumentos = monitor.responsavelDocumentos;
  } else {
    filtro.responsavelDocumentos = { $exists: false };
  }
  const resultado = await Monitor.updateOne(
    filtro,
    { $set: { responsavelDocumentos: false } },
    { runValidators: true }
  );
  return resultado.matchedCount ? { status: 'updated' } : { status: 'changed-before-update' };
}

async function main() {
  const mongoose = require('mongoose');
  const connectDB = require('../config/db');
  const Monitor = require('../models/monitor.model');
  const aplicar = process.argv.includes('--aplicar');
  await connectDB({ dbName: 'intergil2026' });
  const resultado = await migrarResponsavelDocumentos(
    Monitor,
    process.env.MONITOR_RESPONSAVEL_DOCUMENTOS_MATRICULA,
    aplicar
  );
  if (resultado.status === 'not-found') throw new Error('A conta legada não foi encontrada; nenhum dado foi alterado.');
  if (resultado.status === 'changed-before-update') throw new Error('A conta mudou durante a migração; revise o estado e tente novamente.');
  console.log(resultado.status === 'updated'
    ? 'Responsabilidade documental migrada.'
    : resultado.status === 'already-migrated'
      ? 'Responsabilidade documental já estava migrada.'
      : 'Dry-run: conta elegível; use --aplicar somente após revisar a conexão e o alvo.');
}

if (require.main === module) {
  main().catch(erro => { console.error(erro.message); process.exitCode = 1; })
    .finally(() => require('mongoose').disconnect());
}

module.exports = { validarMatricula, migrarResponsavelDocumentos };
