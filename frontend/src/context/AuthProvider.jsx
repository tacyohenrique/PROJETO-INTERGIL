// Arquivo: intergil-client/src/context/AuthContext.js
import React, { createContext, useState, useContext, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api'; 
import { rotaLoginExpirada } from './sessao-expirada.mjs';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('intergil_user'));
    } catch (e) {
      return null;
    }
  });
  
  const [token, setToken] = useState(localStorage.getItem('intergil_token'));
  const [loading, setLoading] = useState(false); 
  const [error, setError] = useState(null); // Adicionei state de erro global se precisar
  const navigate = useNavigate();

  useEffect(() => {
    if (token) {
      api.defaults.headers.common['Authorization'] = `Bearer ${token}`;
    }
  }, [token]);

  useEffect(() => {
    const id = api.interceptors.response.use(r => r, err => {
      const tokenAtual = localStorage.getItem('intergil_token');
      if (err.response?.status === 401 && !err.config?.url?.startsWith('/auth/') &&
          tokenAtual && err.config?.headers?.Authorization === `Bearer ${tokenAtual}`) {
        let usuario;
        try { usuario = JSON.parse(localStorage.getItem('intergil_user') || 'null'); } catch { usuario = null; }
        localStorage.removeItem('intergil_token');
        localStorage.removeItem('intergil_user');
        delete api.defaults.headers.common.Authorization;
        // A rota protegida deve receber o novo usuário e a navegação no mesmo render.
        React.startTransition(() => {
          setUser(null);
          setToken(null);
          navigate(rotaLoginExpirada(usuario), { replace: true, state: { sessaoExpirada: true } });
        });
      }
      return Promise.reject(err);
    });
    return () => api.interceptors.response.eject(id);
  }, [navigate]);

  const iniciarSessaoAluno = ({token: novoToken, user: aluno}) => {
    localStorage.setItem('intergil_token', novoToken);
    localStorage.setItem('intergil_user', JSON.stringify(aluno));
    setToken(novoToken);
    setUser(aluno);
    api.defaults.headers.common.Authorization = 'Bearer ' + novoToken;
  };

  // === LOGIN GESTÃO ===
  const loginGestao = async (nome, password) => {
    setLoading(true);
    try {
      const response = await api.post('/auth/login-gestao', {
        nome: nome,
        senha: password, 
      });

      const { token: newToken, user: newUser } = response.data;
      localStorage.setItem('intergil_token', newToken);
      localStorage.setItem('intergil_user', JSON.stringify(newUser));
      setToken(newToken);
      setUser(newUser);

      api.defaults.headers.common['Authorization'] = `Bearer ${newToken}`;
      navigate('/admin-dashboard');
      
    } catch (error) {
      console.error('Falha no login da Gestão:', error);
      throw error.response?.data?.message || 'Erro desconhecido';
    } finally {
      setLoading(false);
    }
  };

  // === LOGIN MONITOR ===
  const loginMonitor = async (matricula, password) => {
    setLoading(true);
    try {
      const response = await api.post('/auth/login-monitor', {
        matricula: matricula,
        senha: password,
      });

      const { token: newToken, user: newUser } = response.data;
      localStorage.setItem('intergil_token', newToken);
      localStorage.setItem('intergil_user', JSON.stringify(newUser));
      setToken(newToken);
      setUser(newUser);

      api.defaults.headers.common['Authorization'] = `Bearer ${newToken}`;
      navigate(newUser.agrTv && !newUser.temModalidades ? '/monitor-momentos' : '/monitor-dashboard');
      
    } catch (error) {
      console.error('Falha no login do Monitor:', error);
      throw error.response?.data?.message || 'Erro desconhecido';
    } finally {
      setLoading(false);
    }
  };

  const logout = () => {
    localStorage.removeItem('intergil_token');
    localStorage.removeItem('intergil_user');
    setToken(null);
    setUser(null);
    delete api.defaults.headers.common['Authorization'];
    navigate('/');
  };

  const value = {
    user,
    token,
    loading,
    error,
    iniciarSessaoAluno,
    loginGestao,
    loginMonitor,
    logout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  return useContext(AuthContext);
};
