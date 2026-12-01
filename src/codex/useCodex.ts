import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import type { CodexEntry, Volume, Work } from '../types';

/** Charge l'œuvre, ses fiches et le texte de ses tomes (pour les apparitions et la détection). */
export function useCodex(workId: string) {
  const [work, setWork] = useState<Work | null>(null);
  const [entries, setEntries] = useState<CodexEntry[] | null>(null);
  const [volumes, setVolumes] = useState<Volume[] | null>(null);
  const [error, setError] = useState('');
  const reload = useCallback(() => api.codex(workId).then(setEntries).catch((e) => setError(e.message)), [workId]);
  useEffect(() => {
    let off = false;
    api.work(workId).then(async (w) => {
      if (off) return;
      setWork(w);
      const vols = await Promise.all(w.volumes.map((v) => api.volume(v.id)));
      if (!off) setVolumes(vols.sort((a, b) => a.number - b.number));
    }).catch((e) => setError(e.message));
    reload();
    return () => { off = true; };
  }, [workId, reload]);
  return { work, entries, volumes, error, reload, setEntries };
}

const SPOIL_KEY = (workId: string) => `dreamy:spoilers:${workId}`;
export const getSpoilerSafe = (workId: string) => { try { return localStorage.getItem(SPOIL_KEY(workId)) !== 'off'; } catch { return true; } };
export const setSpoilerSafe = (workId: string, on: boolean) => { try { localStorage.setItem(SPOIL_KEY(workId), on ? 'on' : 'off'); } catch { /* ignore */ } };
