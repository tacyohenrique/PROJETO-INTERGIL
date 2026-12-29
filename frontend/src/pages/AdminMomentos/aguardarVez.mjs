export async function aguardarVez(enviar, signal, avisar, intervalo = 3000) {
  for (let tentativa = 0; ; tentativa++) {
    signal.throwIfAborted();
    try {
      return await enviar();
    } catch (erro) {
      if (erro.response?.status !== 429) throw erro;
      if (tentativa >= 5) {
        const fila = new Error('A fila continua ocupada. Reenvie o mesmo arquivo para continuar.');
        fila.name = 'FilaOcupada';
        throw fila;
      }
      avisar(true);
      try {
        await new Promise((resolve, reject) => {
          const parar = () => {
            clearTimeout(timer);
            reject(signal.reason);
          };
          const timer = setTimeout(() => {
            signal.removeEventListener('abort', parar);
            resolve();
          }, intervalo);
          signal.addEventListener('abort', parar, { once: true });
          if (signal.aborted) parar();
        });
      } finally {
        avisar(false);
      }
    }
  }
}
