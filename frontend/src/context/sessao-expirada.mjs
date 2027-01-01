export const avisoSessaoExpirada = 'Sua sessão expirou. Entre novamente para continuar.';

export function rotaLoginExpirada(usuario) {
  if (usuario?.role === 'gestao') return '/login-admin';
  if (usuario?.role === 'monitor') return '/login-monitor';
  return '/login';
}
