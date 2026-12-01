import { useState } from 'react';
import { api } from '../api';
import type { CodexEntry, CodexType, Volume } from '../types';
import { CODEX_TYPES } from './codex';
import { CoverPicker } from '../components/CoverPicker';
import { toRoman } from '../import/structure';

interface Props { workId: string; entry?: CodexEntry; entries: CodexEntry[]; volumes: Volume[]; onSaved: (e: CodexEntry) => void; onClose: () => void; defaultType?: CodexType }

/** Création / modification d'une fiche du codex. */
export function CodexEditor({ workId, entry, entries, volumes, onSaved, onClose, defaultType }: Props) {
  const [f, setF] = useState({
    name: entry?.name || '', type: (entry?.type || defaultType || 'personnage') as CodexType, aliases: (entry?.aliases || []).join(', '),
    summary: entry?.summary || '', description: entry?.description || '', date: entry?.date || '', order: String(entry?.order ?? 0),
    link: entry?.link !== false, reveal: entry?.revealAt ? `${entry.revealAt.volume}:${entry.revealAt.chapter}` : '',
    image: entry?.image || null as string | null,
  });
  const [fields, setFields] = useState(entry?.fields?.length ? entry.fields : [{ label: '', value: '' }]);
  const [relations, setRelations] = useState(entry?.relations || []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const others = entries.filter((e) => e.id !== entry?.id).sort((a, b) => a.name.localeCompare(b.name, 'fr'));

  const save = async (ev: React.FormEvent) => {
    ev.preventDefault();
    // Un même nom ne doit désigner qu'une fiche (sinon les liens du lecteur sont ambigus).
    const mine = [f.name, ...f.aliases.split(',')].map((a) => a.trim().toLowerCase()).filter(Boolean);
    const clash = others.find((o) => [o.name, ...o.aliases].some((n) => mine.includes(n.trim().toLowerCase())));
    if (clash && !window.confirm(`« ${clash.name} » utilise déjà un de ces noms. Le lecteur ne saura pas vers quelle fiche renvoyer.\n\nAstuce : supprime la fiche en double (ou retire le surnom). Enregistrer quand même ?`)) return;
    setBusy(true); setError('');
    const [rv, rc] = f.reveal ? f.reveal.split(':').map(Number) : [];
    const body = {
      name: f.name, type: f.type, aliases: f.aliases.split(',').map((a) => a.trim()).filter(Boolean), summary: f.summary, description: f.description,
      date: f.date, order: Number(f.order) || 0, link: f.link, revealAt: f.reveal ? { volume: rv, chapter: rc } : null,
      fields: fields.filter((x) => x.label.trim() || x.value.trim()), relations: relations.filter((r) => r.id),
      ...(f.image?.startsWith('data:') ? { imageDataUrl: f.image } : {}), ...(!f.image && entry?.image ? { removeImage: true } : {}),
    };
    try {
      onSaved(entry ? await api.updateCodex(entry.id, body) : await api.createCodex(workId, body));
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <form className="modal codex-editor" onClick={(e) => e.stopPropagation()} onSubmit={save}>
        <h2>{entry ? `Modifier « ${entry.name} »` : 'Nouvelle fiche'}</h2>
        <div className="form-grid">
          <label>Nom<input value={f.name} onChange={set('name')} required autoFocus placeholder="Frank Horrigan" /></label>
          <label>Type<select value={f.type} onChange={set('type')}>{CODEX_TYPES.map((t) => <option key={t.id} value={t.id}>{t.icon} {t.label}</option>)}</select></label>
          <label className="span2">Autres noms / surnoms <small className="muted">(séparés par des virgules ; ils seront aussi reconnus dans le texte)</small>
            <input value={f.aliases} onChange={set('aliases')} placeholder="Frank, Horrigan, le géant" /></label>
          <label className="span2">Résumé <small className="muted">(une ou deux phrases, affichées dans la carte du lecteur)</small>
            <textarea rows={2} value={f.summary} onChange={set('summary')} maxLength={500} /></label>
          {f.type === 'evenement' && <>
            <label>Date / époque<input value={f.date} onChange={set('date')} placeholder="2242, 23 octobre 2077, Jour 4…" /></label>
            <label>Ordre dans la chronologie<input type="number" value={f.order} onChange={set('order')} /></label>
          </>}
        </div>

        <span className="field-label">Caractéristiques</span>
        <div className="kv-rows">
          {fields.map((x, i) => (
            <div className="kv-row" key={i}>
              <input placeholder="Taille, Affiliation, Arme…" value={x.label} onChange={(e) => setFields(fields.map((y, j) => (j === i ? { ...y, label: e.target.value } : y)))} />
              <input placeholder="3,65 m" value={x.value} onChange={(e) => setFields(fields.map((y, j) => (j === i ? { ...y, value: e.target.value } : y)))} />
              <button type="button" className="icon-btn" onClick={() => setFields(fields.filter((_, j) => j !== i))} title="Retirer">✕</button>
            </div>
          ))}
          <button type="button" className="link-btn" onClick={() => setFields([...fields, { label: '', value: '' }])}>+ Ajouter une caractéristique</button>
        </div>

        <label className="field">Description<textarea rows={6} value={f.description} onChange={set('description')} placeholder="Histoire, personnalité, rôle dans le récit…" /></label>

        <span className="field-label">Relations</span>
        <div className="kv-rows">
          {relations.map((r, i) => (
            <div className="kv-row" key={i}>
              <input placeholder="compagne, mentor, ennemi…" value={r.label} onChange={(e) => setRelations(relations.map((y, j) => (j === i ? { ...y, label: e.target.value } : y)))} />
              <select value={r.id} onChange={(e) => setRelations(relations.map((y, j) => (j === i ? { ...y, id: e.target.value } : y)))}>
                <option value="">— choisir une fiche —</option>
                {others.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
              </select>
              <button type="button" className="icon-btn" onClick={() => setRelations(relations.filter((_, j) => j !== i))} title="Retirer">✕</button>
            </div>
          ))}
          {others.length > 0 ? <button type="button" className="link-btn" onClick={() => setRelations([...relations, { id: '', label: '' }])}>+ Ajouter une relation</button>
            : <small className="muted">Crée d’autres fiches pour pouvoir les relier.</small>}
        </div>

        <div className="form-grid">
          <label className="span2">Anti-spoiler : fiche révélée à partir de…
            <select value={f.reveal} onChange={set('reveal')}>
              <option value="">Toujours visible</option>
              {volumes.map((v) => (
                <optgroup key={v.id} label={`Tome ${toRoman(v.number)}`}>
                  {v.content.chapters.map((c, i) => <option key={i} value={`${v.number}:${i}`}>{c.title}</option>)}
                </optgroup>
              ))}
            </select>
          </label>
          <label className="check-inline span2"><input type="checkbox" checked={f.link} onChange={(e) => setF({ ...f, link: e.target.checked })} /> Rendre ce nom cliquable dans le lecteur</label>
          <div className="span2"><CoverPicker value={f.image} onChange={(image) => setF({ ...f, image })} label="Portrait / illustration" /></div>
        </div>
        {error && <div className="alert">{error}</div>}
        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose}>Annuler</button>
          <button className="btn btn-gold" disabled={busy}>{busy ? 'Enregistrement…' : 'Enregistrer'}</button>
        </div>
      </form>
    </div>
  );
}
