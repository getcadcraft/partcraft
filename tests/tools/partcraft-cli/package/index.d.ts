/* SPDX-License-Identifier: Apache-2.0 */
// @getcadcraft/partcraft: PartCraft parts from your own program. The `part` calls are those of TypeScript scripts (part-api.d.ts).
import type { PartApi } from './part-api';
export type * from './part-api';

/** A refused change; nothing of the changes that were waiting was applied. */
export class PartError extends Error {}

export interface BuildResult {
  kernel: 'exact' | 'mesh';
  note: string | null;
  /** mm³ */
  volume: number;
  area: number;
  bbox: { min: number[]; max: number[] } | null;
  bodies: { index: number; volume: number; area: number; bbox: { min: number[]; max: number[] }; mass: number | null }[];
  errors: { step: string; message: string }[];
}

/** A part opened by a program: the script calls of `part`, plus apply, build, toJSON and export. */
export interface ProgramPart extends Omit<PartApi, never> {
  readonly name: string;
  /** Apply the changes made since the last apply, all or nothing (build and export do it themselves). */
  apply(): Promise<{ count: number }>;
  build(options?: { kernel?: 'exact' | 'mesh' }): Promise<BuildResult>;
  /** The .partcraft.json text. Call apply() first when changes are waiting. */
  toJSON(): string;
  /** `up` (usdz, usda, usdc only): the file's up axis; default 'y' for usdz (viewers on phones), 'z' for usda and usdc. */
  export(format: 'step' | 'stl' | '3mf' | 'glb' | 'usdz' | 'usda' | 'usdc', options?: { kernel?: 'exact' | 'mesh'; up?: 'y' | 'z' }): Promise<Uint8Array>;
}

/** Serve the package's files from somewhere else (a browser or worker). Call before openPart or newPart. */
export function configure(options: { baseUrl?: string }): void;
export function openPart(source: Uint8Array | ArrayBuffer | string | object): Promise<ProgramPart>;
export function newPart(name?: string): Promise<ProgramPart>;
export function runScript(source: string, options: { part: ProgramPart; compiler?: { ts: unknown; lib: string } | null; budget?: number }):
  Promise<{ ok: boolean; output: string; count: number; error?: { message: string; line: number } }>;
