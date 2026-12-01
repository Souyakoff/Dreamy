import { useMemo, useState } from 'react';
import { api } from '../api';
import type { CodexEntry, CodexType, Volume } from '../types';
import { CODEX_TYPES, computeAppearances, detectNames } from './codex';

interface Props { workId: string; entries: CodexEntry[]; volumes: Volume[]; onCreated: () => void; onClose: () => void }

/** Propose de créer des fiches pour les noms propres fréquents du texte. */
export function DetectDialog({ workId, entries, volumes, onCreated, onClose }: Props) {
  const candidates = useMemo(() => detectNames(volumes, entries, 3), [volumes, entries]);
  const [rows, setRows] = useState(() => candidates.map((c) => ({ ...c, on: c.count >= 5 })));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const chosen = rows.filter((r) => r.on);

  const create = async () => {
    setBusy(true); setError('');
    try {
      const drafts = chosen.map((r) => ({ name: r.name, type: r.type, aliases: [] as string[] }));
      // Première apparition = moment où la fiche est révélée (anti-spoiler).
      const app = computeAppearances(drafts.map((d, i) => ({ ...d, id: String(i), link: true } as unknown as CodexEntry)), volumes);
      await api.createCodexMany(workId, drafts.map((d, i) => {
        const first = app.get(String(i))?.[0];
        return { ...d, revealAt: first && (first.volumeNumber > 1 || first.chapter > 0) ? { volume: first.volumeNumber, chapter: first.chapter } : null };
      }));
      onCreated();
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };

  return (
    <div className="modal-backdrop" onClick={busy ? undefined : onClose}>
      <div className="modal detect-modal" onClick={(e) => e.stopPropagation()}>
        <h2>Détecter dans le texte</h2>
        <p className="muted">Noms propres qui reviennent souvent dans tes tomes. Coche ceux qui méritent une fiche et vérifie leur type ; tu pourras tout compléter ensuite. Chaque fiche sera révélée à partir de sa première apparition.</p>
        {!rows.length && <p>Aucun nouveau nom trouvé (ils ont peut-être déjà leur fiche).</p>}
        {rows.length > 0 && (
          <div className="detect-tools">
            <button type="button" className="link-btn" onClick={() => setRows(rows.map((r) => ({ ...r, on: true })))}>Tout cocher</button>
            <button type="button" className="link-btn" onClick={() => setRows(rows.map((r) => ({ ...r, on: false })))}>Tout décocher</button>
          </div>
        )}
        <div className="detect-list">
          {rows.map((r, i) => (
            <label key={r.name} className={`detect-row ${r.on ? '' : 'off'}`}>
              <input type="checkbox" checked={r.on} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, on: e.target.checked } : x)))} />
              <strong>{r.name}</strong>
              <small>{r.count} mentions</small>
              <select value={r.type} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, type: e.target.value as CodexType } : x)))}>
                {CODEX_TYPES.map((t) => <option key={t.id} value={t.id}>{t.icon} {t.label}</option>)}
              </select>
            </label>
          ))}
        </div>
        {error && <div className="alert">{error}</div>}
        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose} disabled={busy}>Fermer</button>
          <button type="button" className="btn btn-gold" onClick={create} disabled={busy || !chosen.length}>{busy ? 'Création…' : `Créer ${chosen.length} fiche${chosen.length > 1 ? 's' : ''}`}</button>
        </div>
      </div>
    </div>
  );
}
