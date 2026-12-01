// FamiliaApp - envia notificações (Web Push) a partir dos gatilhos do banco.
// Chamada pelo próprio banco (notify_send) com o cabeçalho x-notify-secret.
// As chaves VAPID são geradas aqui na 1ª chamada e ficam só no banco (push_config).
import { createClient } from 'npm:@supabase/supabase-js@2.49.4';
import webpush from 'npm:web-push@3.6.7';

const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

type Rec = Record<string, string | null>;
interface Msg { to: string[]; title: string; body: string; tag: string; url?: string }

function same(a: string, b: string) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

async function config() {
  const { data, error } = await sb.rpc('push_config_get');
  if (error) throw error;
  if (!data.vapid_public) {
    const k = webpush.generateVAPIDKeys();
    await sb.rpc('push_config_set_vapid', { pub: k.publicKey, priv: k.privateKey });
    return (await sb.rpc('push_config_get')).data;
  }
  return data;
}

async function build(table: string, op: string, r: Rec): Promise<Msg | null> {
  const { data: members } = await sb.from('members').select('id,name');
  const all = (members ?? []).map((m) => m.id as string);
  const name = (id: string | null) => members?.find((m) => m.id === id)?.name ?? 'Alguém';
  const except = (ids: (string | null)[], who: string | null) => [...new Set(ids)].filter((x): x is string => !!x && x !== who);

  // avisos montados pelo próprio banco (contas, gastos fixos, cópia do mês); to = null → todos
  if (op === 'CUSTOM') {
    const c = r as unknown as { to: string[] | null; title: string; body: string; tag: string; url?: string };
    return { to: c.to?.length ? c.to : all, title: c.title, body: c.body, tag: c.tag, url: c.url };
  }
  if (table === 'tasks' && op === 'INSERT') {
    if (r.assignee_id === r.created_by) return null;
    const body = r.created_by ? `${name(r.created_by)} pediu: ${r.title}` : `Sua vez: ${r.title}`;
    return { to: [r.assignee_id!], title: 'Nova tarefa', body, tag: `task-${r.id}` };
  }
  if (table === 'tasks' && op === 'UPDATE') {
    if (r.done_by === r.assignee_id) return null;
    return { to: except([r.assignee_id, r.created_by], r.done_by), title: 'Tarefa concluída',
      body: `${name(r.done_by)} fez "${r.title}"${r.photo_path ? ' (com foto)' : ''}`, tag: `task-${r.id}`,
      url: r.photo_path ? 'tarefas?ver=historico' : undefined };
  }
  if (table === 'tasks' && op === 'REMINDER') {
    return { to: [r.assignee_id!], title: 'Faltam 2 horas', body: `${r.title} vence logo.`, tag: `task-${r.id}` };
  }
  if (table === 'posts') {
    return { to: except(all, r.member_id), title: `Recado de ${name(r.member_id)}`, body: r.body ?? '', tag: `post-${r.id}` };
  }
  if (table === 'shopping_items') {
    const qty = r.qty ? ` (${r.qty})` : '';
    return { to: except(all, r.added_by), title: 'Lista de compras',
      body: `${name(r.added_by)} adicionou ${r.name}${qty}`, tag: 'compras' };
  }
  return null;
}

Deno.serve(async (req) => {
  try {
    const cfg = await config();
    if (!same(req.headers.get('x-notify-secret') ?? '', cfg.notify_secret)) {
      return new Response('forbidden', { status: 403 });
    }
    const { table, op, record } = await req.json();
    // INIT: chamada diária do cron "acordado" (a leitura acima já passa pela API do banco)
    if (op === 'INIT') return Response.json({ ok: true });
    // CLEANUP: apaga fotos de tarefa com mais de 30 dias (o Storage não deixa apagar por SQL)
    if (op === 'CLEANUP') {
      const { data: names } = await sb.rpc('old_task_photos');
      const list = (names ?? []) as string[];
      if (list.length) {
        await sb.storage.from('task-photos').remove(list);
        await sb.from('tasks').update({ photo_path: null }).in('photo_path', list);
      }
      return Response.json({ removed: list.length });
    }

    const msg = await build(table, op, record ?? {});
    if (!msg || !msg.to.length) return Response.json({ sent: 0 });

    webpush.setVapidDetails('mailto:familia-app@users.noreply.github.com', cfg.vapid_public, cfg.vapid_private);
    const { data: subs } = await sb.from('push_subscriptions').select('*').in('member_id', msg.to);
    const payload = JSON.stringify({ title: msg.title, body: msg.body, tag: msg.tag, url: msg.url });
    const results = await Promise.all((subs ?? []).map(async (s) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload,
          { TTL: 60 * 60 * 12, urgency: 'high' });
        return 'ok';
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) await sb.from('push_subscriptions').delete().eq('endpoint', s.endpoint);
        return `erro ${code ?? (e as Error).message}`;
      }
    }));
    return Response.json({ sent: results.filter((x) => x === 'ok').length, results });
  } catch (e) {
    console.error(e);
    return new Response(String((e as Error).message ?? e), { status: 500 });
  }
});
