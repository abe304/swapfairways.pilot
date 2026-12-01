// Socios que por ahora no reciben ningún correo de la app: ni los
// automáticos (T, S, E) ni los avisos de solicitudes. Iván Betancourt es
// admin solo para ayudar con marketing (pedido del fundador, 2026-12-01).
// Para que vuelva a recibirlos, quita su id de aquí.
const SIN_CORREOS = new Set<string>(["d9aa7c3c-0189-41ca-8213-b3274c84437a"]);

export function sinCorreos(userId: string) {
  return SIN_CORREOS.has(userId);
}
