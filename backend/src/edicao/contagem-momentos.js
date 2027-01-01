function pipelineTotalFotos(filtro) {
  return [
    { $match: filtro },
    { $project: {
      prontas: { $filter: {
        input: { $ifNull: ['$midias', []] }, as: 'midia', cond: { $eq: ['$$midia.estado', 'pronta'] }
      } },
      midiasAusentes: { $in: [{ $type: '$midias' }, ['missing', 'null']] },
      urlLegada: { $cond: [{ $eq: [{ $type: '$url' }, 'string'] }, { $ne: ['$url', ''] }, false] }
    } },
    { $project: { fotos: { $cond: [
      { $gt: [{ $size: '$prontas' }, 0] }, { $size: '$prontas' },
      { $cond: [{ $and: ['$midiasAusentes', '$urlLegada'] }, 1, 0] }
    ] } } },
    { $group: { _id: null, total: { $sum: '$fotos' } } }
  ];
}

module.exports = { pipelineTotalFotos };
