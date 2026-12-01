import type { Backend } from './backend';
import { mock } from './mock';
import { withOffline } from './offline';

// Sem as chaves do Supabase no .env, o app roda em modo teste (memória).
let base: Backend = mock;
if (import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_KEY) {
  base = (await import('./live')).live;
}
// sem internet: lê o que ficou guardado e põe gastos, compras e recados numa fila
const api: Backend = withOffline(base);
export { api };
