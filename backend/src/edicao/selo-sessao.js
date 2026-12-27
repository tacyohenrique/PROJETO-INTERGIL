const { createHmac } = require('node:crypto');

// Muda junto com a senha gravada. Assim, trocar a senha encerra as sessões antigas.
const seloDaSenha = senha => createHmac('sha256', process.env.JWT_SECRET).update(String(senha)).digest('base64url').slice(0, 22);

module.exports = { seloDaSenha };
