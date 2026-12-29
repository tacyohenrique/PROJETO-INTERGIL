const dias = { 'Terça-feira': '2026-12-01', 'Quarta-feira': '2026-12-02',
  'Quinta-feira': '2026-12-03', 'Sexta-feira': '2026-12-04' };

function dataISO(data) {
  if (typeof data !== 'string') return '';
  const partes = data.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  return dias[data] || (partes ? [partes[3], partes[2], partes[1]].join('-') : data);
}

function intervalo(horario) {
  const partes = /^(\d{2}:\d{2})[–-](\d{2}:\d{2})$/.exec(horario);
  return partes ? partes.slice(1) : [];
}

function validar(body) {
  const { data, inicio, fim, aDefinir } = body;
  if (typeof data !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(data) ||
      !Number.isFinite(Date.parse(data)) || new Date(data).toISOString().slice(0, 10) !== data)
    throw Object.assign(new Error('Informe uma data válida.'), { status: 400 });
  const hora = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
  if (aDefinir !== true && (typeof inicio !== 'string' || typeof fim !== 'string' ||
      !hora.test(inicio) || !hora.test(fim) || inicio >= fim))
    throw Object.assign(new Error('Informe início e fim válidos, com o fim depois do início.'), { status: 400 });
  return { data, horario: aDefinir === true ? 'A definir' : inicio + '–' + fim };
}

function conflitos(modalidades, horario, ignorar) {
  const [inicio, fim] = intervalo(horario.horario);
  if (!inicio) return [];
  const local = horario.local.trim().toLowerCase();
  return modalidades.flatMap(mod => mod.horarios.filter(item => {
    const [a, b] = intervalo(item.horario);
    return String(item._id) !== ignorar && dataISO(item.data) === horario.data &&
      item.local.trim().toLowerCase() === local && a < fim && inicio < b;
  }).map(item => ({ modalidade: mod.nome, horario: item.horario })));
}
module.exports = { validar, conflitos };
