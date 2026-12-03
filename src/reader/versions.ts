// Versions d'un tome : comparaison avant import, et « nouveautés depuis ta dernière lecture ».
import type { ChapterInfo, VolumeContent, VolumeMeta } from '../types';

const normTitle = (t: string) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const words = (c: VolumeContent) => c.chapters.reduce((n, ch) => n + ch.blocks.reduce((m, b) => m + b.html.replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length, 0), 0);
/** Même normalisation que le serveur : seul le texte du récit compte. */
const sig = (ch: { blocks: { html: string }[] }) => ch.blocks.map((b) => b.html).join(' ')
  .replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/[’‘ʼ]/g, "'").replace(/[“”«»]/g, '"').replace(/[\s\u00a0\u202f]+/g, ' ').trim();

/** Même logique que le serveur : chapitres comparés par titre. */
export function diffContent(prev: VolumeContent, next: VolumeContent) {
  const before = new Map(prev.chapters.map((ch) => [normTitle(ch.title), sig(ch)]));
  const added: string[] = [], modified: string[] = [];
  for (const ch of next.chapters) {
    const old = before.get(normTitle(ch.title));
    if (old === undefined) added.push(ch.title);
    else if (old !== sig(ch)) modified.push(ch.title);
  }
  const titles = new Set(next.chapters.map((ch) => normTitle(ch.title)));
  const removed = prev.chapters.filter((ch) => !titles.has(normTitle(ch.title))).map((ch) => ch.title);
  return { added, modified, removed, wordsDelta: words(next) - words(prev), same: !added.length && !modified.length && !removed.length && JSON.stringify(prev.front) === JSON.stringify(next.front) };
}

// ---- dernière lecture (dans le navigateur du lecteur)
const KEY = (id: string) => `dreamy:seen:${id}`;
export const getSeen = (id: string): string | null => { try { return localStorage.getItem(KEY(id)); } catch { return null; } };
export const markSeen = (id: string) => { try { localStorage.setItem(KEY(id), new Date().toISOString()); } catch { /* ignore */ } };

/** Chapitres ajoutés ou modifiés depuis une date (null = jamais lu : rien de « nouveau »). */
export function changedSince(info: ChapterInfo[] | undefined, since: string | null): { index: number; info: ChapterInfo }[] {
  if (!info || !since) return [];
  return info.map((c, index) => ({ index, info: c })).filter((x) => x.info.status && x.info.updatedAt > since);
}

export const newForReader = (v: VolumeMeta) => changedSince(v.chapterInfo, getSeen(v.id));

export const fmtDate = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
export const fmtDateTime = (iso: string) => new Date(iso).toLocaleString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
export const signed = (n: number) => `${n >= 0 ? '+' : '−'}${Math.abs(n).toLocaleString('fr-FR')}`;
