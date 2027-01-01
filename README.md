# Intergil

**Português** · [English](README.en.md)

Aplicação para organizar os jogos interclasses. A equipe de gestão acompanha inscrições, equipes e punições. O painel reúne modalidades, resultados e classificação.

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

[Trello público](https://trello.com/b/yTHuUKMU)

## Migração da responsabilidade documental

A exceção antiga para uma conta de monitor foi substituída pelo campo `responsavelDocumentos`. Antes de publicar esta versão, configure `MONGO_URI` e `MONITOR_RESPONSAVEL_DOCUMENTOS_MATRICULA` para a conta que a versão anterior excluía. O comando abaixo apenas verifica o alvo; confira a conexão e o alvo antes da execução que grava:

```bash
node backend/src/edicao/migrar-responsavel-documentos.js
node backend/src/edicao/migrar-responsavel-documentos.js --aplicar
```

A migração é idempotente e só atualiza o monitor exato para `responsavelDocumentos: false`. Sem a variável de alvo válida ou sem encontrar a conta, encerra sem escrita. Não rode contra produção sem backup e revisão do responsável.
