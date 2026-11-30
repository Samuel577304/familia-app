import type { Backend } from './backend';
import { mock } from './mock';

// Sem as chaves do Supabase no .env, o app roda em modo teste (memória).
let api: Backend = mock;
if (import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_KEY) {
  api = (await import('./live')).live;
}
export { api };
