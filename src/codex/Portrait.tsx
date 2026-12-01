import type { CodexEntry } from '../types';
import { codexType } from './codex';

function hue(s: string) { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 360; return h; }
const initials = (n: string) => n.split(/[\s-]+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

/** Portrait d'une fiche : image, ou médaillon avec initiales. */
export function Portrait({ entry, size = 64 }: { entry: Pick<CodexEntry, 'name' | 'image' | 'type'>; size?: number }) {
  if (entry.image) return <div className="portrait" style={{ width: size, height: size, backgroundImage: `url('${entry.image}')` }} />;
  const h = hue(entry.name);
  return (
    <div className="portrait gen" style={{ width: size, height: size, fontSize: size * 0.36, background: `radial-gradient(circle at 35% 30%, hsl(${h} 45% 42%), hsl(${h} 50% 18%))` }}>
      <span>{initials(entry.name) || codexType(entry.type).icon}</span>
      <i style={{ fontSize: Math.max(11, size * 0.22) }}>{codexType(entry.type).icon}</i>
    </div>
  );
}
