import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useAdmin } from '../admin';
import type { VersionChanges, VersionEntry, VolumeMeta } from '../types';
import { fmtDateTime, signed } from '../reader/versions';
import { toRoman } from '../import/structure';

export function ChangesSummary({ c }: { c: VersionChanges }) {
  return (
    <ul className="changes">
      {c.added.length > 0 && <li className="d-add">+ {c.added.length} chapitre{c.added.length > 1 ? 's' : ''} : {c.added.join(', ')}</li>}
      {c.modified.length > 0 && <li className="d-mod">✎ modifié{c.modified.length > 1 ? 's' : ''} : {c.modified.join(', ')}</li>}
      {c.removed.length > 0 && <li className="d-del">− retiré{c.removed.length > 1 ? 's' : ''} : {c.removed.join(', ')}</li>}
      {c.frontChanged && <li className="d-mod">✎ avant-propos modifié</li>}
      <li className="d-words">{signed(c.wordsDelta)} mots</li>
    </ul>
  );
}

/** Versions successives d'un tome, avec lecture et restauration des anciennes. */
export function HistoryDialog({ vol, onClose, onRestored }: { vol: VolumeMeta; onClose: () => void; onRestored: () => void }) {
  const { login } = useAdmin();
  const [list, setList] = useState<VersionEntry[] | null>(null);
  const [busy, setBusy] = useState('');
  useEffect(() => { api.history(vol.id).then(setList).catch(() => setList([])); }, [vol.id]);

  const restore = async (h: VersionEntry) => {
    if (!(await login())) return;
    if (!window.confirm(`Revenir à la version ${h.version || 'archivée'} du ${fmtDateTime(h.contentDate)} ?\n\nLa version actuelle (${vol.version || 'sans numéro'}) sera elle-même gardée dans l’historique.`)) return;
    setBusy(h.id);
    try { await api.restoreVersion(vol.id, h.id); onRestored(); } finally { setBusy(''); }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal history-modal" onClick={(e) => e.stopPropagation()}>
        <h2>Historique du tome {toRoman(vol.number)}</h2>
        <ol className="versions">
          <li className="current">
            <div className="v-head"><strong>Version {vol.version || 'actuelle'}</strong><span className="v-tag">actuelle</span></div>
            <small>{vol.chapterCount} chapitres · {vol.words.toLocaleString('fr-FR')} mots{vol.contentUpdatedAt ? ` · texte du ${fmtDateTime(vol.contentUpdatedAt)}` : ''}</small>
            {vol.lastChanges && <ChangesSummary c={vol.lastChanges} />}
          </li>
          {list?.map((h) => (
            <li key={h.id}>
              <div className="v-head"><strong>Version {h.version || 'sans numéro'}</strong><small>remplacée le {fmtDateTime(h.savedAt)}</small></div>
              <small>{h.chapterCount} chapitres · {h.words.toLocaleString('fr-FR')} mots · texte du {fmtDateTime(h.contentDate)}</small>
              {h.changes && <ChangesSummary c={h.changes} />}
              <div className="v-actions">
                <Link className="link-btn" to={`/lire/${vol.id}?version=${h.id}`}>Lire cette version</Link>
                <button className="link-btn" onClick={() => restore(h)} disabled={Boolean(busy)}>{busy === h.id ? 'Restauration…' : 'Restaurer'}</button>
              </div>
            </li>
          ))}
        </ol>
        {list && !list.length && <p className="muted">Pas encore d’ancienne version : elles apparaîtront ici chaque fois que tu remplaceras le texte de ce tome (nouvelle version du manuscrit).</p>}
        {!list && <p className="muted">Chargement…</p>}
        <div className="modal-actions"><button className="btn" onClick={onClose}>Fermer</button></div>
      </div>
    </div>
  );
}
