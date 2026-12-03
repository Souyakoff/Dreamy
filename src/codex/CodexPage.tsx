import { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useAdmin } from '../admin';
import type { CodexEntry, CodexType } from '../types';
import { applyDocumentTheme, resolveTheme, themeTitle } from '../themes';
import { CODEX_TYPES, codexType, computeAppearances, furthestPosition, isRevealed } from './codex';
import { getSpoilerSafe, setSpoilerSafe, useCodex } from './useCodex';
import { Portrait } from './Portrait';
import { CodexEditor } from './CodexEditor';
import { DetectDialog } from './DetectDialog';
import { toRoman } from '../import/structure';

const chapterLabel = (vols: { number: number; content: { chapters: { title: string }[] } }[], v: number, c: number) => {
  const vol = vols.find((x) => x.number === v);
  return `${vols.length > 1 ? `Tome ${toRoman(v)} · ` : ''}${vol?.content.chapters[c]?.title || `chapitre ${c + 1}`}`;
};

export function CodexPage() {
  const { id = '' } = useParams();
  const { work, entries, volumes, error, reload } = useCodex(id);
  const { login } = useAdmin();
  const [tab, setTab] = useState<'all' | CodexType>('all');
  const [q, setQ] = useState('');
  const [safe, setSafe] = useState(() => getSpoilerSafe(id));
  const [editing, setEditing] = useState<CodexEntry | 'new' | null>(null);
  const [detecting, setDetecting] = useState(false);
  // Lien « chercher les nouveaux noms » après une mise à jour de tome.
  const [params, setParams] = useSearchParams();
  useEffect(() => {
    if (params.get('detecter') === '1' && entries && volumes) { setParams({}, { replace: true }); login().then((ok) => ok && setDetecting(true)); }
  }, [params, entries, volumes]); // eslint-disable-line react-hooks/exhaustive-deps

  const theme = work ? resolveTheme(work) : null;
  useEffect(() => { if (theme) applyDocumentTheme(theme); return () => applyDocumentTheme('classique'); }, [theme]);

  const appearances = useMemo(() => (entries && volumes ? computeAppearances(entries, volumes) : new Map()), [entries, volumes]);
  const position = useMemo(() => (work ? furthestPosition(work.volumes) : null), [work]);
  const locked = (e: CodexEntry) => safe && !isRevealed(e, position);

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (entries || [])
      .filter((e) => tab === 'all' || e.type === tab)
      .filter((e) => !needle || [e.name, ...e.aliases, e.summary].join(' ').toLowerCase().includes(needle))
      .sort((a, b) => (tab === 'evenement' ? a.order - b.order || a.date.localeCompare(b.date, 'fr', { numeric: true }) : 0)
        || (appearances.get(b.id)?.reduce((n: number, x: { count: number }) => n + x.count, 0) || 0) - (appearances.get(a.id)?.reduce((n: number, x: { count: number }) => n + x.count, 0) || 0)
        || a.name.localeCompare(b.name, 'fr'));
  }, [entries, tab, q, appearances]);

  const guard = async (fn: () => void) => { if (await login()) fn(); };

  if (error) return <div className="empty"><h2>Codex introuvable</h2><p>{error}</p><Link to="/">Retour</Link></div>;
  if (!work || !entries || !volumes) return <div className="empty"><p>Ouverture du codex…</p></div>;

  const counts = new Map(CODEX_TYPES.map((t) => [t.id, entries.filter((e) => e.type === t.id).length]));
  const lockedCount = entries.filter(locked).length;

  return (
    <div className="codex-page">
      <Link to={`/oeuvre/${work.id}`} className="back-link">← {themeTitle(work.title, theme!)}</Link>
      <header className="codex-head">
        <div>
          <div className="eyebrow">Codex</div>
          <h1>{themeTitle(work.title, theme!)}</h1>
          <p className="muted">{entries.length ? `${entries.length} fiche${entries.length > 1 ? 's' : ''} — personnages, lieux, factions et chronologie de l’univers.` : 'Le codex rassemble les personnages, lieux, factions et événements de ton univers.'}</p>
        </div>
        <div className="codex-actions">
          <button className="btn btn-gold" onClick={() => guard(() => setEditing('new'))}>+ Nouvelle fiche</button>
          <button className="btn" onClick={() => guard(() => setDetecting(true))} disabled={!volumes.length}>🔍 Détecter dans le texte</button>
        </div>
      </header>

      {!entries.length ? (
        <div className="codex-empty panel">
          <h2>Par où commencer ?</h2>
          <p>Laisse Dreamy parcourir tes tomes : il repère les noms qui reviennent souvent (personnages, lieux, factions) et te propose de créer leurs fiches en un clic.</p>
          <button className="btn btn-gold big" onClick={() => guard(() => setDetecting(true))} disabled={!volumes.length}>🔍 Détecter les noms dans le texte</button>
        </div>
      ) : (
        <>
          <nav className="codex-tabs">
            <button className={tab === 'all' ? 'active' : ''} onClick={() => setTab('all')}>Tout <small>{entries.length}</small></button>
            {/* La chronologie reste toujours accessible, même vide. */}
            {CODEX_TYPES.filter((t) => counts.get(t.id) || t.id === 'evenement').map((t) => (
              <button key={t.id} className={tab === t.id ? 'active' : ''} onClick={() => setTab(t.id)}>{t.icon} {t.plural} <small>{counts.get(t.id)}</small></button>
            ))}
          </nav>
          <div className="codex-filters">
            <input className="search" placeholder="Rechercher une fiche…" value={q} onChange={(e) => setQ(e.target.value)} />
            <label className="check-inline" title="Masque les fiches des chapitres que tu n’as pas encore lus">
              <input type="checkbox" checked={safe} onChange={(e) => { setSafe(e.target.checked); setSpoilerSafe(id, e.target.checked); }} />
              Protection anti-spoilers{safe && lockedCount ? ` (${lockedCount} masquée${lockedCount > 1 ? 's' : ''})` : ''}
            </label>
          </div>

          {tab === 'evenement' && !list.length && !q ? (
            <div className="codex-empty panel">
              <h2>📅 La chronologie de ton univers</h2>
              <p>Ajoute les grands événements de ton histoire (la guerre, une bataille, la découverte d’un bunker…) avec leur date ou leur époque : ils s’affichent ici dans l’ordre, sur une frise.</p>
              <p className="muted">Astuce : le champ « Ordre » permet de classer les événements dont la date est floue (« Avant-guerre », « Jour 4 »…).</p>
              <button className="btn btn-gold big" onClick={() => guard(() => setEditing('new'))}>+ Ajouter un événement</button>
            </div>
          ) : tab === 'evenement' ? (
            <ol className="timeline">
              {list.map((e) => (
                <li key={e.id} className={locked(e) ? 'locked' : ''}>
                  <div className="tl-date">{locked(e) ? '???' : e.date || '—'}</div>
                  <Link to={`/oeuvre/${work.id}/codex/${e.id}`} className="tl-card">
                    <strong>{locked(e) ? 'Événement non débloqué' : e.name}</strong>
                    {locked(e) ? <small>🔒 Débloqué à « {chapterLabel(volumes, e.revealAt!.volume, e.revealAt!.chapter)} »</small> : e.summary && <span>{e.summary}</span>}
                  </Link>
                </li>
              ))}
            </ol>
          ) : (
            <div className="codex-grid">
              {list.map((e) => {
                const app = appearances.get(e.id) as { count: number }[] | undefined;
                const lock = locked(e);
                return (
                  <Link key={e.id} to={`/oeuvre/${work.id}/codex/${e.id}`} className={`codex-tile ${lock ? 'locked' : ''}`}>
                    <Portrait entry={e} size={72} />
                    <div className="ct-body">
                      <small>{codexType(e.type).label}</small>
                      <strong>{e.name}</strong>
                      {lock ? <span className="ct-lock">🔒 Débloquée à « {chapterLabel(volumes, e.revealAt!.volume, e.revealAt!.chapter)} »</span>
                        : <span className="ct-summary">{e.summary || (e.aliases.length ? `alias ${e.aliases.join(', ')}` : '')}</span>}
                      {app && <em>{app.length} chapitre{app.length > 1 ? 's' : ''} · {app.reduce((n, x) => n + x.count, 0)} mentions</em>}
                    </div>
                  </Link>
                );
              })}
              {!list.length && <p className="muted">Aucune fiche ne correspond.</p>}
            </div>
          )}
        </>
      )}

      {editing && <CodexEditor workId={work.id} entry={editing === 'new' ? undefined : editing} entries={entries} volumes={volumes}
        defaultType={tab !== 'all' ? tab : undefined} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />}
      {detecting && <DetectDialog workId={work.id} entries={entries} volumes={volumes} onClose={() => setDetecting(false)} onCreated={() => { setDetecting(false); reload(); }} />}
    </div>
  );
}
