import { sysColor } from '../lib/colors';
import type { Member } from '../lib/types';

export function Avatar({ m, size = 32 }: { m?: Member; size?: number }) {
  return (
    <span className="avatar" aria-hidden
      style={{ width: size, height: size, fontSize: size * 0.55, ['--c' as string]: sysColor(m?.color ?? 'gray') }}>
      {m?.emoji ?? '?'}
    </span>
  );
}

export function PeopleChips({ members, selected, onToggle }: {
  members: Member[]; selected: string[]; onToggle: (id: string) => void;
}) {
  return (
    <div className="chips ui">
      {members.map((m) => {
        const i = selected.indexOf(m.id);
        return (
          <button key={m.id} type="button" className={`chip ${i >= 0 ? 'on' : ''}`} onClick={() => onToggle(m.id)}
            aria-pressed={i >= 0}>
            <span>{m.emoji}</span>{m.name}{selected.length > 1 && i >= 0 ? <b>· {i + 1}º</b> : null}
          </button>
        );
      })}
    </div>
  );
}
