const mongoose = require('mongoose');

const LIMITE = 100;
const TAMANHO_MAXIMO_BUSCA = 100;

function normalizarBusca(valor) {
  if (valor === undefined) return { busca: '' };
  if (typeof valor !== 'string') return { erro: 'A busca precisa ser um texto.' };
  const busca = valor.trim();
  if (busca.length > TAMANHO_MAXIMO_BUSCA) {
    return { erro: `A busca deve ter no máximo ${TAMANHO_MAXIMO_BUSCA} caracteres.` };
  }
  return { busca };
}

function escaparRegex(texto) {
  return texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function decodificarCursor(valor) {
  if (valor === undefined) return { cursor: null };
  if (typeof valor !== 'string' || valor.length > 128) return { erro: 'A paginação dos registros é inválida. Recarregue a lista.' };
  try {
    const [dataTexto, id, ...extra] = Buffer.from(valor, 'base64url').toString('utf8').split('|');
    const data = new Date(dataTexto);
    if (extra.length || !dataTexto || Number.isNaN(data.getTime()) || !mongoose.isObjectIdOrHexString(id)) {
      return { erro: 'A paginação dos registros é inválida. Recarregue a lista.' };
    }
    return { cursor: { data, id: new mongoose.Types.ObjectId(id) } };
  } catch {
    return { erro: 'A paginação dos registros é inválida. Recarregue a lista.' };
  }
}

function cursorDeLog(log) {
  return Buffer.from(`${new Date(log.timestamp).toISOString()}|${log._id}`).toString('base64url');
}

function filtroDeLogs(busca, cursor) {
  const partes = [];
  if (busca) {
    const regex = new RegExp(escaparRegex(busca), 'i');
    partes.push({ $or: [{ autor: regex }, { acao: regex }] });
  }
  if (cursor) {
    partes.push({ $or: [
      { timestamp: { $lt: cursor.data } },
      { timestamp: cursor.data, _id: { $lt: cursor.id } }
    ] });
  }
  return partes.length ? { $and: partes } : {};
}

module.exports = { LIMITE, normalizarBusca, cursorDeLog, decodificarCursor, filtroDeLogs };
