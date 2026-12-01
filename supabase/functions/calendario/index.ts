// FamiliaApp - agenda da família como calendário assinável (.ics) para o Google Agenda e o Calendário do iPhone.
// Sem JWT: o acesso é pelo token secreto da URL (?t=...). No banco fica só o hash SHA-256 do token.
// Nunca registrar a URL nem o token em log.
import { createClient } from 'npm:@supabase/supabase-js@2.49.4';
import { buildIcs, type CalEvent } from './ics.ts';

const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

const notFound = () => new Response('Not found', { status: 404, headers: { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' } });

async function sha256hex(s: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

Deno.serve(async (req) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return notFound();
  const token = new URL(req.url).searchParams.get('t') ?? '';
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return notFound(); // 32 bytes em base64url

  try {
    const { data: owner, error } = await sb.from('calendar_tokens').select('member_id').eq('token_hash', await sha256hex(token)).maybeSingle();
    if (error) throw new Error('consulta do token');
    if (!owner) return notFound();

    const { data: events, error: e2 } = await sb.from('events').select('id,title,kind,on_date,at_time,created_at').order('on_date');
    if (e2) throw new Error('consulta da agenda');

    const body = buildIcs((events ?? []) as CalEvent[]);
    return new Response(req.method === 'HEAD' ? null : body, {
      headers: {
        'Content-Type': 'text/calendar; charset=utf-8',
        'Content-Disposition': 'inline; filename="familia.ics"',
        'Cache-Control': 'private, max-age=900',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (e) {
    console.error('calendario: falha', (e as Error).message); // sem URL, sem token
    return new Response('Erro', { status: 500, headers: { 'Cache-Control': 'no-store' } });
  }
});
