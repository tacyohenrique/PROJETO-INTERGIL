const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const { uploadLogoComMensagem } = require('../src/middleware/upload.middleware');

const uploads = path.join(__dirname, '../uploads');
let server;
let baseUrl;
let createdUploadsDirectory = false;

test.before(async () => {
  try { await fs.access(uploads); }
  catch { await fs.mkdir(uploads, { recursive: true }); createdUploadsDirectory = true; }
  const app = express();
  app.post('/hall', uploadLogoComMensagem('logo'), (_req, res) => res.json({ ok: true }));
  server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  if (server) await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  if (createdUploadsDirectory) await fs.rm(uploads, { recursive: true, force: true });
});

async function enviar(nome, tipo, conteudo) {
  const form = new FormData();
  form.append('logo', new Blob([conteudo], { type: tipo }), nome);
  const resposta = await fetch(baseUrl + '/hall', { method: 'POST', body: form });
  return { status: resposta.status, body: await resposta.json() };
}

test('upload rejeitado por tipo informa formatos aceitos', async () => {
  const resposta = await enviar('equipe.pdf', 'application/pdf', 'fixture');
  assert.equal(resposta.status, 400);
  assert.equal(resposta.body.message, 'Formato de imagem não aceito. Envie PNG, JPG, WEBP ou GIF.');
});

test('upload acima de 5 MB informa o limite', async () => {
  const resposta = await enviar('equipe.png', 'image/png', Buffer.alloc(5 * 1024 * 1024 + 1));
  assert.equal(resposta.status, 400);
  assert.equal(resposta.body.message, 'A imagem deve ter no máximo 5 MB.');
});

test('arquivo no campo errado informa o campo esperado', async () => {
  const form = new FormData();
  form.append('foto', new Blob(['fixture'], { type: 'image/png' }), 'equipe.png');
  const resposta = await fetch(baseUrl + '/hall', { method: 'POST', body: form });
  assert.equal(resposta.status, 400);
  assert.equal((await resposta.json()).message, 'Envie uma única imagem no campo “Brasão da equipe campeã”.');
});
