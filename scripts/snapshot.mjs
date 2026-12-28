#!/usr/bin/env node
// Nightly snapshot job: saves dated copies of public sources so PracticePedia
// can quote them when a site refuses the server, and say what the text
// was on a given date.
//
//   npm run snapshot                       # all sources
//   npm run snapshot -- --only pcaob,usc   # some sources
//   npm run snapshot -- --dir /path/store  # another folder (default data/snapshots)
//
// Set SOURCE_MCP_USER_AGENT to an honest name and contact, e.g.
// "PracticePedia (hello@practicepedia.ai; +https://practicepedia.ai)". Run it from a machine the sources
// answer; pcaobus.org refuses some cloud servers.

import { makeNet } from '../src/snapshot/net.js';
import { runSnapshot } from '../src/snapshot/run.js';

const args = process.argv.slice(2);
const arg = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
if (arg('dir')) process.env.PRACTICEPEDIA_SNAPSHOT_DIR = arg('dir');

const only = arg('only') ? arg('only').split(',') : undefined;
const run = await runSnapshot({ net: makeNet(), only, log: console.log });
const ok = Object.values(run.sources).some((s) => s.new || s.changed || s.same);
process.exitCode = ok ? 0 : 1;
