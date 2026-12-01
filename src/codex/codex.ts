// Outils du codex : reconnaissance des noms dans le texte, apparitions, détection de noms propres, anti-spoiler.
import type { CodexEntry, CodexType, Volume } from '../types';

export const CODEX_TYPES: { id: CodexType; label: string; plural: string; icon: string }[] = [
  { id: 'personnage', label: 'Personnage', plural: 'Personnages', icon: '👤' },
  { id: 'lieu', label: 'Lieu', plural: 'Lieux', icon: '🏛' },
  { id: 'faction', label: 'Faction', plural: 'Factions', icon: '⚔' },
  { id: 'objet', label: 'Objet / projet', plural: 'Objets & projets', icon: '⚙' },
  { id: 'evenement', label: 'Événement', plural: 'Chronologie', icon: '📅' },
  { id: 'autre', label: 'Autre', plural: 'Divers', icon: '✦' },
];
export const codexType = (t: string) => CODEX_TYPES.find((x) => x.id === t) || CODEX_TYPES[CODEX_TYPES.length - 1];

const escRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Apostrophes droites et courbes considérées comme identiques. */
const flexApos = (s: string) => escRe(s).replace(/['’]/g, "['’]");

export interface Matcher { re: RegExp; byName: Map<string, CodexEntry> }

/** Expression qui trouve tous les noms et surnoms (les plus longs d'abord : « Frank Horrigan » avant « Frank »). */
export function buildMatcher(entries: CodexEntry[]): Matcher | null {
  const byName = new Map<string, CodexEntry>();
  for (const e of entries) {
    if (e.link === false) continue;
    for (const n of [e.name, ...(e.aliases || [])]) {
      const k = n.trim();
      if (k.length >= 2 && !byName.has(norm(k))) byName.set(norm(k), e);
    }
  }
  if (!byName.size) return null;
  const names = [...new Set(entries.flatMap((e) => (e.link === false ? [] : [e.name, ...(e.aliases || [])])).map((n) => n.trim()).filter((n) => n.length >= 2))]
    .sort((a, b) => b.length - a.length);
  const re = new RegExp(`(?<![\\p{L}\\p{N}_])(${names.map(flexApos).join('|')})(?![\\p{L}\\p{N}_])`, 'gu');
  return { re, byName };
}
const norm = (s: string) => s.replace(/’/g, "'");

export const entryFor = (m: Matcher, text: string) => m.byName.get(norm(text));

/** Entoure les mentions d'un élément (déjà nettoyé) par <span class="codex-ref" data-codex="id">. */
export function wrapMentions(el: HTMLElement, m: Matcher, skipFirstWord = false) {
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) nodes.push(n as Text);
  for (const node of nodes) {
    if ((node.parentElement as HTMLElement | null)?.closest('a, .codex-ref')) continue;
    const text = node.data;
    // Le premier mot d'un paragraphe à lettrine reste sans lien (sinon « N » + « ox » souligné).
    const skipUntil = skipFirstWord && node === nodes[0] ? text.search(/\S/) + 1 : -1;
    m.re.lastIndex = 0;
    let match: RegExpExecArray | null;
    let last = 0;
    const frag = document.createDocumentFragment();
    while ((match = m.re.exec(text))) {
      const e = entryFor(m, match[1]);
      if (!e || match.index < skipUntil) continue;
      frag.append(text.slice(last, match.index));
      const span = document.createElement('span');
      span.className = 'codex-ref';
      span.dataset.codex = e.id;
      span.textContent = match[1];
      frag.append(span);
      last = match.index + match[1].length;
    }
    if (last === 0) continue;
    frag.append(text.slice(last));
    node.replaceWith(frag);
  }
}

/** Ne garde le lien que sur la première mention de chaque fiche dans une page. */
export function keepFirstMentions(html: string): string {
  const seen = new Set<string>();
  return html.replace(/<span class="codex-ref" data-codex="([^"]+)">([\s\S]*?)<\/span>/g, (all, id, inner) => {
    if (seen.has(id)) return inner;
    seen.add(id);
    return all;
  });
}

// ---------------------------------------------------------------- anti-spoiler

export interface Position { volume: number; chapter: number }
export const isRevealed = (e: CodexEntry, at: Position | null) =>
  !e.revealAt || (at !== null && (at.volume > e.revealAt.volume || (at.volume === e.revealAt.volume && at.chapter >= e.revealAt.chapter)));

/** Position la plus avancée atteinte par ce lecteur dans une œuvre (enregistrée par le lecteur). */
export function furthestPosition(volumes: { id: string; number: number }[]): Position | null {
  let best: Position | null = null;
  for (const v of volumes) {
    try {
      const f = JSON.parse(localStorage.getItem(`dreamy:furthest:${v.id}`) || 'null') as { chapter: number } | null;
      if (f && (!best || v.number > best.volume || (v.number === best.volume && f.chapter > best.chapter))) best = { volume: v.number, chapter: f.chapter };
    } catch { /* ignore */ }
  }
  return best;
}

// ---------------------------------------------------------------- apparitions

export interface Appearance { volumeId: string; volumeNumber: number; chapter: number; chapterTitle: string; count: number }

const plain = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');

/** Compte les mentions de chaque fiche, chapitre par chapitre. */
export function computeAppearances(entries: CodexEntry[], volumes: Volume[]): Map<string, Appearance[]> {
  const out = new Map<string, Appearance[]>();
  const m = buildMatcher(entries.map((e) => ({ ...e, link: true })));
  if (!m) return out;
  for (const v of [...volumes].sort((a, b) => a.number - b.number)) {
    v.content.chapters.forEach((ch, ci) => {
      const counts = new Map<string, number>();
      for (const b of ch.blocks) {
        const text = plain(b.html);
        m.re.lastIndex = 0;
        let match: RegExpExecArray | null;
        while ((match = m.re.exec(text))) {
          const e = entryFor(m, match[1]);
          if (e) counts.set(e.id, (counts.get(e.id) || 0) + 1);
        }
      }
      for (const [id, count] of counts) {
        out.set(id, [...(out.get(id) || []), { volumeId: v.id, volumeNumber: v.number, chapter: ci, chapterTitle: ch.title, count }]);
      }
    });
  }
  return out;
}

// ---------------------------------------------------------------- détection de noms propres

const STOP = new Set(`Le La Les Un Une Des Du De Il Elle Ils Elles On Nous Vous Je Tu Ce Cet Cette Ces Son Sa Ses Leur Leurs Mon Ma Mes Ton Ta Tes Notre Votre Nos Vos
Mais Et Ou Donc Or Ni Car Si Quand Alors Puis Ensuite Enfin Pourtant Cependant Aussi Ainsi Comme Lorsque Pendant Après Avant Depuis Dans Sur Sous Avec Sans Pour Par Chez Vers Entre Contre
Qui Que Quoi Dont Où Oui Non Pas Bien Très Plus Moins Tout Toute Tous Toutes Rien Personne Chaque Aucun Aucune Même Encore Déjà Toujours Jamais Peut Voici Voilà
Ici Là Bon Bonne Merci Pardon Monsieur Madame Mademoiselle Docteur Chapitre Prologue Épilogue Volume Tome Version Continuité Sommaire Fin Partie Note
Lundi Mardi Mercredi Jeudi Vendredi Samedi Dimanche Janvier Février Mars Avril Mai Juin Juillet Août Septembre Octobre Novembre Décembre
Ok Hey Ah Oh Eh Hum Bref Certes Soudain Parfois Seul Seule Quelques Quelque Plusieurs Certains Certaines Autre Autres Celui Celle Ceux Celles Lui Eux Moi Toi Soi
Est Sont Était Étaient Sera Seront Fait Faire Dit Dire Va Vais Allez Viens Regarde Attends Écoute Reste Rentre Dors Une Deux Trois Quatre Cinq`.split(/\s+/));

const FACTION_RE = /\b(Enclave|Confrérie|Minutemen|Rail|Ordre|Guilde|Clan|Légion|Brotherhood|Alliance|Empire|Rébellion|Conseil|Armée|Garde|Maison|Famille|Tribu|Compagnie|Corporation|Ligue|Église|Culte|Syndicat)\b/u;
const PLACE_RE = /\b(Abri|Vault|City|Ville|Cité|Institut|Commonwealth|Sanctuary|Base|Station|Forêt|Mont|Montagne|Château|Royaume|Île|Lac|Rivière|Fleuve|Port|Désert|Planète|Secteur|Quartier|Tour|Temple|Village|Bunker|Wasteland)\b/u;

export interface Candidate { name: string; count: number; type: CodexType }

/** Repère les noms propres fréquents (mots à majuscule hors début de phrase, groupes « Frank Horrigan »…). */
export function detectNames(volumes: Volume[], existing: CodexEntry[], min = 3): Candidate[] {
  const known = new Set(existing.flatMap((e) => [e.name, ...(e.aliases || [])]).map((n) => norm(n).toLowerCase()));
  const counts = new Map<string, number>();
  const word = "\\p{Lu}[\\p{L}'’\\-]*[\\p{L}]|\\p{Lu}\\p{Lu}+(?:-\\d+)?";
  const re = new RegExp(`(?<![\\p{L}\\p{N}])((?:${word})(?:\\s(?:${word}))*(?:\\s\\d{1,4}(?![\\d,.]\\d))?)(?![\\p{L}\\p{N}])`, 'gu');
  const withArticle = new Map<string, number>();
  for (const v of volumes) for (const ch of v.content.chapters) for (const b of ch.blocks) {
    if (b.t === 'h') continue;
    const text = plain(b.html);
    re.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text))) {
      // Ignore le premier mot d'une phrase (sauf s'il fait partie d'un groupe de noms).
      const before = text.slice(0, match.index).trimEnd();
      const sentenceStart = !before || /[.!?…:»—–-]$/.test(before);
      let parts = match[1].split(/\s/);
      if (sentenceStart && parts.length === 1 && STOP.has(parts[0])) continue;
      while (parts.length && STOP.has(parts[0])) parts = parts.slice(1);
      if (!parts.length) continue;
      if (sentenceStart && parts.length === 1) {
        // Un mot seul en début de phrase : compté seulement s'il apparaît aussi ailleurs (vérifié plus bas).
        counts.set(`^${parts[0]}`, (counts.get(`^${parts[0]}`) || 0) + 1);
        continue;
      }
      const name = parts.join(' ').replace(/['’]s$/, '');
      if (name.length < 3 || STOP.has(name)) continue;
      counts.set(name, (counts.get(name) || 0) + 1);
      if (/(?:^|[\s(«])(?:l['’]|le|la|les|du|au|aux|des|de la|à la)$/i.test(text.slice(Math.max(0, match.index - 7), match.index).trimEnd() + (/['’]$/.test(text.slice(0, match.index)) ? '' : '')) || /(?:^|\s)l['’]$/i.test(text.slice(Math.max(0, match.index - 3), match.index))) {
        withArticle.set(name, (withArticle.get(name) || 0) + 1);
      }
    }
  }
  // Les mots vus en début de phrase s'ajoutent s'ils existent aussi en milieu de phrase.
  for (const [k, n] of [...counts]) if (k.startsWith('^')) { const w = k.slice(1); if (counts.has(w)) counts.set(w, counts.get(w)! + n); counts.delete(k); }
  const out: Candidate[] = [];
  for (const [name, count] of counts) {
    if (count < min || known.has(norm(name).toLowerCase())) continue;
    const isAcronym = /^\p{Lu}{2,}(?:-\d+)?$/u.test(name);
    const articled = (withArticle.get(name) || 0) / count > 0.4;
    let type: CodexType = 'personnage';
    if (isAcronym) type = /-\d+$/.test(name) ? 'objet' : 'faction';
    else if (FACTION_RE.test(name)) type = 'faction';
    else if (PLACE_RE.test(name) || articled) type = 'lieu';
    out.push({ name, count, type });
  }
  // Un nom seul inclus dans un nom complet plus fréquent devient plutôt un surnom : on le garde mais après.
  return out.sort((a, b) => b.count - a.count).slice(0, 80);
}
