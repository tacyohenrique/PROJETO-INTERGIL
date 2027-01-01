// Arquivo: intergil-client/src/pages/AdminLog/index.js
// VERSÃO 2.0 - "DES-HACKEADO"

import React, { useState, useEffect, useRef } from 'react';
import api from '../../api'; // A nossa API
import './style.css'; // O CSS que acabamos de criar
import { FaHistory } from 'react-icons/fa';

// Funçãozinha para deixar a data bonita (pt-BR)
const formatarData = (isoString) => {
  if (!isoString) return 'Data inválida';
  try {
    const data = new Date(isoString);
    const dia = data.toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    });
    const hora = data.toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit'
    });
    return `${dia} às ${hora}`;
  } catch (e) {
    return 'Data inválida';
  }
};

const AdminLog = () => {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [busca, setBusca] = useState('');
  const [proximoCursor, setProximoCursor] = useState(null);
  const [error, setError] = useState(null);
  const requestId = useRef(0);

  const fetchLogs = async (termo, cursor = null, acrescentar = false, id = ++requestId.current) => {
    try {
      if (acrescentar) setLoadingMore(true);
      else { setLoading(true); setError(null); }
      const response = await api.get('/admin/logs', { params: { busca: termo, ...(cursor && { cursor }) } });
      if (id !== requestId.current) return;
      setLogs(atual => acrescentar ? [...atual, ...response.data.itens] : response.data.itens);
      setProximoCursor(response.data.proximoCursor);
    } catch (err) {
      if (id === requestId.current) setError(err.response?.data?.message || 'Não foi possível carregar o histórico.');
    } finally {
      if (id === requestId.current) {
        setLoading(false);
        setLoadingMore(false);
      }
    }
  };

  useEffect(() => {
    const id = ++requestId.current;
    const timer = setTimeout(() => fetchLogs(busca, null, false, id), 250);
    return () => clearTimeout(timer);
  }, [busca]);

  return (
    <div className="admin-content-inner" style={{padding: '30px'}}>
      
      {/* Título (reusando o estilo do AdminSalas) */}
      <div className="admin-section">
        <h2 style={{borderBottom: '1px dashed var(--text-secondary)', paddingBottom: '15px'}}>
          <FaHistory /> Registro de Ações
        </h2>
      </div>

      {/* O Card que vai conter a lista */}
      <div className="admin-card">
        <h3>Histórico de ações</h3>
        <label className="campo-painel log-busca">
          Buscar por pessoa ou ação
          <input type="search" value={busca} maxLength={100} placeholder="Ex.: modalidade, punição, nome da pessoa"
            onChange={evento => {
              // Invalida a página anterior antes dos 250 ms de espera pela busca.
              requestId.current++;
              setProximoCursor(null);
              setLoadingMore(false);
              setError(null);
              setLoading(true);
              setBusca(evento.target.value);
            }} aria-describedby="admin-log-dica" />
        </label>
        <p id="admin-log-dica" className="log-dica">A busca considera todo o histórico salvo e mostra até 100 resultados por vez.</p>
        
        {loading && <p>Carregando registros do banco de dados...</p>}
        {error && <p className="admin-error" role="alert">{error}</p>}
        
        {!loading && !error && (
          <>
            <ul className="log-list" aria-live="polite">
              {logs.length === 0 ? (
                <li className="log-item" style={{color: 'var(--text-secondary)'}}>
                  {busca ? 'Nenhum registro corresponde a essa busca.' : 'Nenhuma ação registrada ainda.'}
                </li>
              ) : logs.map((log) => (
                <li key={log._id} className="log-item">
                  <span className="log-timestamp">{formatarData(log.timestamp)}</span>
                  <span className="log-autor">{log.autor}</span>
                  <span className="log-acao">{log.acao}</span>
                </li>
              ))}
            </ul>
            {proximoCursor && <button type="button" className="log-carregar" disabled={loadingMore}
              onClick={() => fetchLogs(busca, proximoCursor, true)}>
              {loadingMore ? 'Carregando…' : 'Carregar mais ações'}
            </button>}
          </>
        )}
      </div>
    </div>
  );
};

export default AdminLog;
