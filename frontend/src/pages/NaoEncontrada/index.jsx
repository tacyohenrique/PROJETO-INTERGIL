import React from 'react';
import { Link } from 'react-router-dom';
import './style.css';

export default function NaoEncontrada() {
  return <section className="nao-encontrada" aria-labelledby="nao-encontrada-titulo">
    <p className="arm-sobrelinha">Erro 404</p>
    <h1 id="nao-encontrada-titulo">Página não encontrada</h1>
    <p>Este endereço não existe ou mudou. Escolha para onde ir:</p>
    <nav aria-label="Páginas principais">
      <Link className="arm-botao" to="/">Início</Link>
      <Link className="arm-botao" to="/horarios">Horários</Link>
      <Link className="arm-botao" to="/resultados">Resultados</Link>
    </nav>
  </section>;
}
