/* SPDX-License-Identifier: Apache-2.0 */
/**
 * shell-walls.js — a Shell's faces with a wall thickness of their own (0.15 MW.894). The data is `shell.walls = [{ name, at?, t }]`
 * (kernel.js shellTools builds it, part.js reads it). WALLPICK says which Shell is waiting for a click on a flat face to go in that
 * list rather than in its open faces (the same second pick target a Split face's cutter uses).
 */
export const WALLPICK = { id: null };

/** The thickness a face gets when it is first picked: half as thick again as the base wall, so the change shows (a person types the real one). */
export const defaultWall = (f) => Math.round(f.t * 2 * 1e6) / 1e6;
