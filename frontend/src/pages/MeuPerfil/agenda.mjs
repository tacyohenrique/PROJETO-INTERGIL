function obterIntervalo(horario) {
  const match = /^(\d{2}:\d{2})[–-](\d{2}:\d{2})$/.exec(String(horario || ''));
  return match ? match.slice(1) : null;
}

export function normalizarData(valor) {
  const texto = String(valor || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(texto)) return texto;
  const br = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(texto);
  if (br) return `${br[3]}-${br[2]}-${br[1]}`;
  const dias = { 'terça-feira':'2026-12-01', 'terca-feira':'2026-12-01', 'quarta-feira':'2026-12-02', 'quinta-feira':'2026-12-03', 'sexta-feira':'2026-12-04' };
  return dias[texto.toLocaleLowerCase('pt-BR')] || texto;
}

// Na edição 2026, os nomes da planilha nem sempre coincidem com os do catálogo.
const blocosComuns = new Map([
  [101, 'Fases finais'], [102, 'Duplas'], [104, 'Fases finais'], [106, 'Duplas'],
  [109, 'Tênis de mesa'], [110, 'Masculino e feminino'], [111, 'Misto'],
  [113, 'Individual'], [114, 'Calistenia'], [115, 'Lutas'], [118, 'Duplas'],
  [119, 'Individual'], [120, '3×3'], [125, 'Free Fire'], [126, 'FIFA']
]);

// Os índices das opções fazem parte do código persistido da inscrição.
const blocosPorOpcao = {
  103: ['Individual', 'Dupla masculina', 'Dupla feminina'],
  107: ['5×5 masculino', '3×3 feminino e masculino', '3×3 feminino e masculino', '5x5 feminino'],
  112: ['100 m e 200 m', '100 m e 200 m', '100 m e 200 m', '100 m e 200 m', 'Revezamento', 'Revezamento'],
  127: ['RPG de mesa, PVP e Card Game', 'RPG de mesa, PVP e Card Game', 'Cosplay', 'RPG de mesa, PVP e Card Game']
};

export function agendaDaInscricao(codigos, modalidades) {
  const agenda = [];
  const incluidos = new Set();
  for (const codigo of codigos || []) {
    const codigoTexto = String(codigo);
    const [id, indice] = codigoTexto.split('-');
    const modalidadeInteira = !codigoTexto.includes('-');
    const modalidade = modalidades.find(item => item && String(item._id) === id);
    if (!modalidade) continue;
    const formatos = modalidade.submodalidades || [];
    const formato = modalidadeInteira ? null : formatos[indice]?.nome;
    const categorias = new Set(['Geral']);
    if (formato) {
      categorias.add(formato);
      const comum = blocosComuns.get(Number(id));
      const especifico = blocosPorOpcao[id]?.[indice];
      if (comum) categorias.add(comum);
      if (especifico) categorias.add(especifico);
    }
    for (const horario of modalidade.horarios || []) {
      if (!modalidadeInteira && !categorias.has(horario.categoria)) continue;
      const chave = [id, horario._id || horario.categoria, horario.data, horario.horario, horario.local].join('|');
      if (incluidos.has(chave)) continue;
      incluidos.add(chave);
      agenda.push({ codigo: codigoTexto, modalidade: modalidade.nome, categoria: horario.categoria,
        data: normalizarData(horario.data), horario: horario.horario, local: horario.local });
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
      if (normalizarData(a.data) === normalizarData(b.data) && intervaloB && intervaloA[0] < intervaloB[1] && intervaloB[0] < intervaloA[1])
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
