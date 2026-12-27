# Intergil

Aplicação para organizar os jogos interclasses. A equipe de gestão acompanha inscrições, equipes e punições. O painel reúne modalidades, resultados e classificação.

![Página inicial do Intergil 2026](docs/telas/inicio.webp)

## Telas

As telas usam alunos e resultados inventados.

| Horários | Classificação |
| --- | --- |
| ![Lista de horários e locais por modalidade](docs/telas/horarios.webp) | ![Classificação das salas por pontos](docs/telas/classificacao.webp) |

**Gestão: pontuação e pódios**

![Painel da Gestão com os pontos de cada sala](docs/telas/gestao-pontuacao.webp)

**No celular: inscrição e página da modalidade**

<p>
  <img src="docs/telas/inscricao-celular.webp" alt="Inscrição do aluno com as vagas de cada modalidade" width="260">
  <img src="docs/telas/modalidade-celular.webp" alt="Página do Futsal com edital e chaveamento" width="260">
</p>

## Como funciona

- **Site** (`frontend/`): páginas públicas, inscrição do aluno e painéis da Monitoria e da Gestão. Feito em React com Vite e servido pelo Nginx.
- **API** (`backend/`): confere login, prazo, vagas e pontuação. Feita em Node.js com Express. Avisa as vagas em tempo real por WebSocket.
- **Banco**: MongoDB com replica set, para duas pessoas não ficarem com a mesma última vaga.
- **Processador de fotos e vídeos**: usa a imagem da API com outro comando. Prepara os arquivos enviados para a página Momentos.

O Docker Compose liga as quatro partes juntas.

## Executar localmente

Use Docker Compose e crie um segredo exclusivo para a instância local. Em um terminal Linux, na raiz de um clone de desenvolvimento, execute:

```bash
export JWT_SECRET="$(openssl rand -hex 48)"
export INTERGIL_PORT=18086
docker compose config --quiet
docker compose up -d --build --wait
curl --fail http://127.0.0.1:18086/api/modalidades
```

Abra [a aplicação](http://127.0.0.1:18086). Use `docker compose down` para parar os serviços preservando os volumes. Não reutilize dados de produção.

## Verificar uma mudança

Rode `node --test backend/test/*.test.js` para conferir as regras de inscrição e pontuação. A CI também sobe uma instância isolada do MongoDB com a API e o frontend. Ela testa monitoria, pontuação, momentos e punições.

| Evento | Verificação | Publicação de imagens |
| --- | --- | --- |
| PR para main ou develop | Sim | Não |
| Push ou execução manual em main | Sim | Não |
| Push ou execução manual em develop | Sim | Após sucesso |

Antes de promover alterações, atualize as referências com `git fetch origin`. Confira os commits exclusivos com `git log --left-right --oneline origin/main...origin/develop` e compare os arquivos com `git diff --stat origin/main origin/develop`. Revise especialmente o proxy da API, a configuração do Compose e a pontuação. Abra um PR para main com as mudanças revisadas e acompanhe a CI.

## Quem fez

[Tacyo Henrique](https://github.com/tacyohenrique) e [Erick Gustavo](https://github.com/erickgustavo2025), para a ETE Advogado José David Gil Rodrigues.
