#!/usr/bin/env node
/**
 * Fails when a banned personal name appears anywhere in the source tree.
 *
 * Runs before every build (`prebuild`), so a page, policy, chatbot file or doc
 * that names someone who must not be published cannot reach the live site.
 *
 * The names are stored only as SHA-256 fingerprints: this repository is public,
 * and writing the names here in plain text would publish them again.
 *
 * Matching: every pair of neighbouring words, lower-cased, in either order
 * ("First Last", "LAST, first", "first_last"). A surname on its own is
 * allowed, so place names such as colleges are not caught.
 *
 * To ban another name, add both orders:
 *   node -e 'const c=require("crypto");for(const s of ["first last","last first"])console.log(c.createHash("sha256").update(s).digest("hex"))'
 */
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const BANNED = new Set([
  "d835f96841a9f823ab7579202851f9fe724ac30583721a8e892a30b0bd857cef",
  "621a7fe7e29639870e2b62a3e29e3649200c8fb9927411b8e4d335bc751a2423",
  "2d1c1e0a0bc1ea0ca18f7808507f26948fc2f5d6578102a6fdab250810c56a12",
  "a12bf49338988492285e2e9b8de3c30cec5488c517a90fa04f3d217dd0555ec4",
]);

const SKIP_DIRS = new Set([".git", "node_modules", ".next", ".vercel", ".turbo", "out", "dist", "build", "coverage", ".claude"]);
const BINARY = /\.(png|jpe?g|gif|webp|avif|ico|svg|pdf|mp4|webm|mov|mp3|wav|woff2?|ttf|otf|eot|zip|gz|tgz|wasm|onnx|bin|xlsx|docx|pptx|lockb)$/i;
const MAX_BYTES = 20 * 1024 * 1024;

const sha = (s) => createHash("sha256").update(s).digest("hex");

function* files(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) yield* files(path.join(dir, entry.name));
    } else if (entry.isFile() && !BINARY.test(entry.name)) {
      yield path.join(dir, entry.name);
    }
  }
}

const root = process.cwd();
const hits = [];
for (const file of files(root)) {
  if (statSync(file).size > MAX_BYTES) continue;
  const text = readFileSync(file, "utf8");
  if (text.includes("\0")) continue;
  const lines = text.split("\n");
  lines.forEach((line, i) => {
    const words = line.toLowerCase().split(/[^\p{L}]+/u).filter(Boolean);
    for (let w = 0; w + 1 < words.length; w++) {
      if (BANNED.has(sha(`${words[w]} ${words[w + 1]}`))) {
        hits.push(`${path.relative(root, file)}:${i + 1}`);
        break;
      }
    }
  });
}

if (hits.length) {
  console.error("\n✖ A banned personal name is in these files. Remove it before building:\n");
  for (const h of hits) console.error(`  ${h}`);
  console.error("\n(See scripts/check-banned-names.mjs.)\n");
  process.exit(1);
}
console.log("✓ No banned names found.");
