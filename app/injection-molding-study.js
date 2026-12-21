/* SPDX-License-Identifier: Apache-2.0 */
/**
 * injection-molding-study.js — reads part.studies['injection-molding'], the settings of the Injection Molding Simulation add-on, when a file opens.
 * Registered by the app, not by the add-on, so a part saved with those settings opens whether or not the add-on is added (a key nobody reads is refused).
 * The reader is addons/injection-molding/lib/mold/setup.js (the canonical; injection-molding-setup.js here is a copy, never edit the copy).
 */
import { registerStudyReader } from './part.js';
import { readSetup } from './injection-molding-setup.js';

registerStudyReader('injection-molding', (raw) => readSetup(raw));
