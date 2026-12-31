function obterIntervalo(horario) {
  const match = /^(\d{2}:\d{2})[–-](\d{2}:\d{2})$/.exec(String(horario || ''));
  return match ? match.slice(1) : null;
}

export function agendaDaInscricao(codigos, modalidades) {
  const agenda = [];
  const incluidos = new Set();
  for (const codigo of codigos || []) {
    const codigoTexto = String(codigo);
    const [id, indice] = codigoTexto.split('-');
    const modalidadeInteira = !codigoTexto.includes('-');
    const modalidade = modalidades.find(item => item && String(item._id) === id);
    if (!modalidade) continue;
    const formato = modalidade.submodalidades?.[indice]?.nome;
    for (const horario of modalidade.horarios || []) {
      if (horario.categoria !== 'Geral' && !modalidadeInteira && (!formato || horario.categoria !== formato)) continue;
      const chave = [id, horario._id || horario.categoria, horario.data, horario.horario, horario.local].join('|');
      if (incluidos.has(chave)) continue;
      incluidos.add(chave);
      agenda.push({ codigo: codigoTexto, modalidade: modalidade.nome, categoria: horario.categoria,
        data: horario.data, horario: horario.horario, local: horario.local });
    }
  }
  return agenda.sort((a, b) => String(a.data).localeCompare(String(b.data)) || String(a.horario).localeCompare(String(b.horario)));
}

export function conflitosDaAgenda(agenda) {
  const conflitos = [];
  for (let i = 0; i < agenda.length; i++) {
    const a = agenda[i], intervaloA = obterIntervalo(a.horario);
    if (!intervaloA) continue;
    for (let j = i + 1; j < agenda.length; j++) {
      const b = agenda[j], intervaloB = obterIntervalo(b.horario);
      if (a.data === b.data && intervaloB && intervaloA[0] < intervaloB[1] && intervaloB[0] < intervaloA[1])
        conflitos.push([a, b]);
    }
  }
  return conflitos;
}

export function dataDoHorario(valor) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(valor || ''))) return String(valor || 'Data a definir');
  const data = new Date(valor + 'T12:00:00');
  return Number.isNaN(data.valueOf()) ? valor : new Intl.DateTimeFormat('pt-BR', {
    weekday: 'long', day: 'numeric', month: 'long', timeZone: 'America/Recife'
  }).format(data);
}
