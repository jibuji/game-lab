#!/usr/bin/env node
/**
 * Blind A/B judge against Plants vs. Zombies.
 *
 * Presents one of our screenshots and one real PvZ frame to a vision model with
 * their positions randomised and no labels, so the order preference cannot bias
 * the answer. Prints the verdict, the score per axis, and the single biggest gap.
 *
 *   node tools/judge.mjs --ours shots/a.png --theirs reference/pvz/level1-10.png
 */
import fs from "node:fs";
import path from "node:path";
import { askVlm } from "./vlm.mjs";
import { ROOT } from "./cdp.mjs";

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith("--")) {
      const k = argv[i].slice(2);
      const v = argv[i + 1];
      if (v === undefined || v.startsWith("--")) args[k] = true;
      else {
        args[k] = v;
        i++;
      }
    }
  }
  return args;
}

const PROMPT = `You are shown two screenshots of lane-defence tower-defence games. One of them is Plants vs. Zombies (the 2009 PopCap original). The other is an unknown modern game that is trying to match it.

They are labelled only "Image A" and "Image B". Judge them strictly against Plants vs. Zombies as the standard. Do not be generous.

Score each image 1-10 on:
1. READABILITY — can a panicking player tell, in one glance, what is happening in each lane and which lane is about to break?
2. ART — is it bright, saturated, cartoon, thickly outlined, with instantly identifiable plant and zombie silhouettes? Or is it grey, boxy, primitive, untextured?
3. COMPOSITION — is the board well framed and filling the frame, or is there dead space? Is the HUD readable and not covering the play area?
4. FEEL — does anything in this still frame convey action, impact, personality?
5. OVERALL PvZ PARITY — how close is this to Plants vs. Zombies?

Then answer:
- Which image is Plants vs. Zombies?
- Which image is better overall, and by how much?
- What is THE SINGLE BIGGEST GAP between the non-PvZ image and Plants vs. Zombies? One thing. The one fix that would most improve it.
- Three concrete, specific visual changes that would close that gap (not "make it prettier" — name exact things: colours, sizes, positions, missing elements).`;

export async function judge(oursPath, theirsPath, opts = {}) {
  const a = path.resolve(ROOT, oursPath);
  const b = path.resolve(ROOT, theirsPath);
  for (const p of [a, b]) if (!fs.existsSync(p)) throw new Error("missing image: " + p);

  // Deterministic-by-default randomisation so a re-run can reproduce the order.
  const flip = opts.flip ?? Math.random() < 0.5;
  const images = flip ? [b, a] : [a, b];
  const oursIsA = !flip;

  const { text, model } = await askVlm(images, opts.prompt || PROMPT, {
    model: opts.model,
    maxTokens: opts.maxTokens ?? 2500,
    temperature: 0.2,
  });

  return { text, model, oursIsA, flip, oursPath, theirsPath };
}

import { fileURLToPath } from "node:url";

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
  const args = parseArgs(process.argv.slice(2));
  if (!args.ours || !args.theirs) {
    console.error('usage: node tools/judge.mjs --ours shot.png --theirs reference/pvz/level1-10.png [--flip] [--model m]');
    process.exit(1);
  }
  const r = await judge(args.ours, args.theirs, { flip: !!args.flip, model: args.model });
  console.log(`[ours was Image ${r.oursIsA ? "A" : "B"} | model ${r.model}]\n`);
  console.log(r.text);
  process.exit(0);
}
