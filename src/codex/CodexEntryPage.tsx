import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api';
import { useAdmin } from '../admin';
import { applyDocumentTheme, resolveTheme, themeTitle } from '../themes';
import { codexType, computeAppearances, furthestPosition, isRevealed, type Appearance } from './codex';
import { getSpoilerSafe, useCodex } from './useCodex';
import { Portrait } from './Portrait';
import { CodexEditor } from './CodexEditor';
import { toRoman } from '../import/structure';

export function CodexEntryPage() {
  const { id = '', entryId = '' } = useParams();
  const nav = useNavigate();
  const { work, entries, volumes, error, reload } = useCodex(id);
  const { login } = useAdmin();
  const [editing, setEditing] = useState(false);
  const [reveal, setReveal] = useState(false);

  const theme = work ? resolveTheme(work) : null;
  useEffect(() => { if (theme) applyDocumentTheme(theme); return () => applyDocumentTheme('classique'); }, [theme]);
  useEffect(() => { setReveal(false); window.scrollTo(0, 0); }, [entryId]);

  const entry = entries?.find((e) => e.id === entryId);
  const appearances = useMemo<Appearance[]>(() => (entry && volumes ? computeAppearances([entry], volumes).get(entry.id) || [] : []), [entry, volumes]);

  if (error) return <div className="empty"><h2>Fiche introuvable</h2><p>{error}</p></div>;
  if (!work || !entries || !volumes) return <div className="empty"><p>Chargement…</p></div>;
  if (!entry) return <div className="empty"><h2>Fiche introuvable</h2><Link to={`/oeuvre/${id}/codex`}>Retour au codex</Link></div>;

  const position = furthestPosition(work.volumes);
  const lockedBy = (e: typeof entry) => getSpoilerSafe(id) && !isRevealed(e, position);
  const chapterTitle = (v: number, c: number) => volumes.find((x) => x.number === v)?.content.chapters[c]?.title || `chapitre ${c + 1}`;
  const byId = new Map(entries.map((e) => [e.id, e]));
  const incoming = entries.flatMap((o) => o.relations.filter((r) => r.id === entry.id).map((r) => ({ other: o, label: r.label })));
  const volOf = (num: number) => volumes.find((v) => v.number === num);

  if (lockedBy(entry) && !reveal) {
    return (
      <div className="codex-page">
        <Link to={`/oeuvre/${id}/codex`} className="back-link">← Codex</Link>
        <div className="spoiler-wall panel">
          <div className="sw-icon">🔒</div>
          <h2>Fiche pas encore débloquée</h2>
          <p>Cette fiche est révélée à « {chapterTitle(entry.revealAt!.volume, entry.revealAt!.chapter)} »{volumes.length > 1 ? ` (tome ${toRoman(entry.revealAt!.volume)})` : ''}. Continue ta lecture pour la découvrir sans spoiler.</p>
          <div className="sw-actions">
            {volOf(entry.revealAt!.volume) && <Link className="btn btn-gold" to={`/lire/${volOf(entry.revealAt!.volume)!.id}`}>Reprendre la lecture</Link>}
            <button className="btn" onClick={() => setReveal(true)}>Afficher quand même</button>
          </div>
        </div>
      </div>
    );
  }

  const total = appearances.reduce((n, a) => n + a.count, 0);
  const type = codexType(entry.type);

  return (
    <div className="codex-page">
      <Link to={`/oeuvre/${id}/codex`} className="back-link">← Codex de {themeTitle(work.title, theme!)}</Link>
      <article className="codex-entry">
        <aside className="ce-side">
          <Portrait entry={entry} size={220} />
          {entry.fields.length > 0 && (
            <dl className="ce-fields">
              {entry.fields.map((f, i) => <div key={i}><dt>{f.label}</dt><dd>{f.value}</dd></div>)}
            </dl>
          )}
          <div className="ce-admin">
            <button className="btn" onClick={async () => { if (await login()) setEditing(true); }}>Modifier</button>
            <button className="btn btn-danger" onClick={async () => {
              if (!(await login()) || !window.confirm(`Supprimer la fiche « ${entry.name} » ?`)) return;
              await api.deleteCodex(entry.id); nav(`/oeuvre/${id}/codex`);
            }}>Supprimer</button>
          </div>
        </aside>
        <div className="ce-main">
          <div className="eyebrow">{type.icon} {type.label}{entry.type === 'evenement' && entry.date ? ` · ${entry.date}` : ''}</div>
          <h1>{entry.name}</h1>
          {entry.aliases.length > 0 && <div className="ce-aliases">Aussi appelé {entry.aliases.map((a, i) => <span key={i}>{a}</span>)}</div>}
          {entry.summary && <p className="ce-summary">{entry.summary}</p>}
          {entry.description && <div className="ce-description">{entry.description}</div>}
          {!entry.summary && !entry.description && <p className="muted">Fiche à compléter : clique sur « Modifier » pour ajouter un résumé, une description, des caractéristiques ou un portrait.</p>}

          {(entry.relations.length > 0 || incoming.length > 0) && (
            <section>
              <h2>Relations</h2>
              <div className="ce-relations">
                {entry.relations.map((r, i) => byId.get(r.id) && (
                  <Link key={`o${i}`} to={`/oeuvre/${id}/codex/${r.id}`} className="rel-chip">
                    <Portrait entry={byId.get(r.id)!} size={34} /><span><small>{r.label || 'lié à'}</small>{lockedBy(byId.get(r.id)!) ? '???' : byId.get(r.id)!.name}</span>
                  </Link>
                ))}
                {incoming.filter((x) => !entry.relations.some((r) => r.id === x.other.id)).map((x, i) => (
                  <Link key={`i${i}`} to={`/oeuvre/${id}/codex/${x.other.id}`} className="rel-chip">
                    <Portrait entry={x.other} size={34} /><span><small>{x.label ? `a pour ${x.label}` : 'lié à'}</small>{lockedBy(x.other) ? '???' : x.other.name}</span>
                  </Link>
                ))}
              </div>
            </section>
          )}

          <section>
            <h2>Apparitions</h2>
            {!appearances.length ? <p className="muted">Ce nom n’apparaît pas encore dans le texte{entry.aliases.length ? '' : ' (ajoute peut-être un surnom utilisé dans le récit)'}.</p> : (
              <>
                <p className="muted">{total} mention{total > 1 ? 's' : ''} dans {appearances.length} chapitre{appearances.length > 1 ? 's' : ''} — première apparition : <strong>{appearances[0].chapterTitle}</strong>{volumes.length > 1 ? ` (tome ${toRoman(appearances[0].volumeNumber)})` : ''}.</p>
                <ol className="ce-appearances">
                  {appearances.map((a, i) => (
                    <li key={i}>
                      <Link to={`/lire/${a.volumeId}?chapitre=${a.chapter}`}>
                        {volumes.length > 1 && <small>T.{toRoman(a.volumeNumber)}</small>}
                        <span>{a.chapterTitle}</span>
                        <i className="bar" style={{ width: `${Math.max(6, (a.count / Math.max(...appearances.map((x) => x.count))) * 100)}%` }} />
                        <em>{a.count}</em>
                      </Link>
                    </li>
                  ))}
                </ol>
              </>
            )}
          </section>
        </div>
      </article>
      {editing && <CodexEditor workId={id} entry={entry} entries={entries} volumes={volumes} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); reload(); }} />}
    </div>
  );
}
