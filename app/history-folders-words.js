/* SPDX-License-Identifier: Apache-2.0 */
/** history-folders-words.js: 0.16 MW.1604: the words of folders inside folders; English until the keys are in lang/en.json. */
import { t, has, fill } from './i18n.js';

export const EN = {
  'folders.new_inside': 'New folder',
  'mw1605.open_dropped': 'The file’s welding symbol standard is not one this PartCraft knows, so it was left out.',   // part.js
  'folders.why.same': 'The folder “{name}” already holds exactly these steps.',
  'folders.why.cut': 'These steps cut through the folder “{name}”: pick steps wholly inside it, or all of it.',
  'folders.why.deep': 'Folders go at most {n} deep.',
  'folders.why.in_component': 'No folder can be made inside the component “{name}”: its steps come from the component.',
  'folders.why.itself': 'A folder cannot go inside itself.',
  'folders.file.deep': 'The folder “{name}” is more than {n} folders deep and was left out.',
};
export const tr = (key, vars = {}) => (!EN[key] || has(key) ? t(key, vars) : fill(EN[key], vars));
