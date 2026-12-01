// FamiliaApp - monta o calendário (.ics, RFC 5545) com a agenda da família.
// Sem dependências: roda no Deno (Edge Function) e no Node (teste).

export interface CalEvent {
  id: string;
  title: string;
  kind: 'aniversario' | 'compromisso';
  on_date: string;        // YYYY-MM-DD
  at_time: string | null; // HH:MM[:SS]
  created_at?: string | null;
}

const TZ = 'America/Sao_Paulo';
const CRLF = '\r\n';

/** texto: escapa \ ; , e quebras de linha */
const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

/** dobra linhas com mais de 75 bytes (sem partir caracteres UTF-8) */
function fold(line: string): string {
  const enc = new TextEncoder();
  if (enc.encode(line).length <= 75) return line;
  const out: string[] = [];
  let cur = '';
  let size = 0;
  let limit = 75;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    if (size + n > limit) { out.push(cur); cur = ''; size = 0; limit = 74; } // linhas seguintes começam com espaço
    cur += ch; size += n;
  }
  out.push(cur);
  return out.join(CRLF + ' ');
}

const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (d: Date) => `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}`;
const hms = (d: Date) => `${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}`;
const utcStamp = (d: Date) => `${ymd(d)}T${hms(d)}Z`;

/** data "de parede" (sem fuso) guardada num Date em UTC, para somar dias e horas sem susto */
function wall(date: string, time = '00:00'): Date {
  const [y, m, d] = date.split('-').map(Number);
  const [h, mi] = time.split(':').map(Number);
  return new Date(Date.UTC(y, m - 1, d, h, mi, 0));
}

function dur(minutes: number) {
  const neg = minutes < 0; let m = Math.abs(minutes);
  const h = Math.floor(m / 60); m %= 60;
  return `${neg ? '-' : ''}PT${h ? `${h}H` : ''}${m || !h ? `${m}M` : ''}`;
}

function alarm(trigger: string, text: string) {
  return ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(text)}`, `TRIGGER;RELATED=START:${trigger}`, 'END:VALARM'];
}

function hourLabel(t: string) {
  const [h, m] = t.split(':');
  return m === '00' ? `${Number(h)}h` : `${Number(h)}h${m}`;
}

function vevent(e: CalEvent, stamp: string): string[] {
  const lines = ['BEGIN:VEVENT', `UID:${e.id}@familia-app`, `DTSTAMP:${stamp}`];
  if (e.created_at) {
    const c = new Date(e.created_at);
    if (!isNaN(c.getTime())) lines.push(`CREATED:${utcStamp(c)}`);
  }
  const start = wall(e.on_date);

  if (e.kind === 'aniversario') {
    // dia inteiro, todo ano; 29/02 cai no último dia de fevereiro (28/02 nos anos comuns), como no app
    const end = new Date(start.getTime() + 86400_000);
    const leapDay = e.on_date.slice(5) === '02-29';
    lines.push(
      `DTSTART;VALUE=DATE:${ymd(start)}`, `DTEND;VALUE=DATE:${ymd(end)}`,
      leapDay ? 'RRULE:FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=-1' : 'RRULE:FREQ=YEARLY',
      `SUMMARY:${esc(`Aniversário de ${e.title} 🎂`)}`, 'TRANSP:TRANSPARENT', 'CATEGORIES:Aniversário',
      ...alarm('PT8H', `Hoje é aniversário de ${e.title}.`), // 8h do dia, igual ao aviso do app
    );
  } else if (!e.at_time) {
    const end = new Date(start.getTime() + 86400_000);
    lines.push(
      `DTSTART;VALUE=DATE:${ymd(start)}`, `DTEND;VALUE=DATE:${ymd(end)}`,
      `SUMMARY:${esc(e.title)}`, 'TRANSP:TRANSPARENT',
      ...alarm('PT8H', `Hoje: ${e.title}.`),
    );
  } else {
    const t = e.at_time.slice(0, 5);
    const s = wall(e.on_date, t);
    const end = new Date(s.getTime() + 3600_000); // 1 h de duração
    const [h, m] = t.split(':').map(Number);
    const minutes = h * 60 + m;
    lines.push(
      `DTSTART;TZID=${TZ}:${ymd(s)}T${hms(s)}`, `DTEND;TZID=${TZ}:${ymd(end)}T${hms(end)}`,
      `SUMMARY:${esc(e.title)}`,
    );
    // avisos do app: "Hoje" às 8h (só se o compromisso é depois das 8h) e "Daqui a 1 hora"
    if (minutes > 8 * 60 && minutes - 8 * 60 !== 60) lines.push(...alarm(dur(-(minutes - 8 * 60)), `Hoje: ${e.title} às ${hourLabel(t)}.`));
    lines.push(...alarm('-PT1H', `Daqui a 1 hora: ${e.title} às ${hourLabel(t)}.`));
  }
  lines.push('END:VEVENT');
  return lines;
}

export function buildIcs(events: CalEvent[], now = new Date()): string {
  const stamp = utcStamp(now);
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//FamiliaApp//Agenda//PT-BR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'X-WR-CALNAME:Família', `X-WR-TIMEZONE:${TZ}`, 'X-WR-CALDESC:Aniversários e compromissos do app da família',
    'REFRESH-INTERVAL;VALUE=DURATION:PT1H', 'X-PUBLISHED-TTL:PT1H',
    // Brasília: UTC-3 o ano todo (sem horário de verão desde 2019)
    'BEGIN:VTIMEZONE', `TZID:${TZ}`, 'BEGIN:STANDARD', 'DTSTART:19700101T000000',
    'TZOFFSETFROM:-0300', 'TZOFFSETTO:-0300', 'TZNAME:-03', 'END:STANDARD', 'END:VTIMEZONE',
  ];
  for (const e of events) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(e.on_date)) continue;
    if (e.at_time && !/^\d{2}:\d{2}/.test(e.at_time)) continue;
    lines.push(...vevent(e, stamp));
  }
  lines.push('END:VCALENDAR');
  return lines.map(fold).join(CRLF) + CRLF;
}
