export type BlockType = 'p' | 'h' | 'sep' | 'quote' | 'img' | 'list';
export interface Block { t: BlockType; html: string }
export interface Chapter { title: string; blocks: Block[] }
export interface VolumeContent { front: Block[]; chapters: Chapter[] }

export interface VolumeMeta {
  id: string; workId: string; number: number;
  title: string; subtitle: string; summary: string; version: string;
  cover: string | null; words: number; chapterCount: number;
  createdAt: string; updatedAt: string;
}
export interface Work {
  id: string; title: string; author: string; fandom: string; summary: string;
  subtitle?: string; theme?: string; tags: string[]; status: string; cover: string | null;
  createdAt: string; updatedAt: string; volumes: VolumeMeta[];
}
export interface Volume extends VolumeMeta { content: VolumeContent; work: Omit<Work, 'volumes'> }

export type CodexType = 'personnage' | 'lieu' | 'faction' | 'objet' | 'evenement' | 'autre';
export interface CodexEntry {
  id: string; workId: string; type: CodexType; name: string; aliases: string[];
  summary: string; description: string; image: string | null;
  fields: { label: string; value: string }[];
  relations: { id: string; label: string }[];
  date: string; order: number;
  /** Les noms sont-ils rendus cliquables dans le lecteur ? */
  link: boolean;
  /** Fiche révélée à partir de ce chapitre (anti-spoiler). */
  revealAt: { volume: number; chapter: number } | null;
  createdAt: string; updatedAt: string;
}
