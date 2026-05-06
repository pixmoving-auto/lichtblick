#!/usr/bin/env node

const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const repoRoot = path.resolve(__dirname, "..");
const dryRun = process.argv.includes("--dry-run");

function run(command, args) {
  return execFileSync(command, args, {
    cwd: repoRoot,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const pkg = JSON.parse(fs.readFileSync(path.join(repoRoot, "package.json"), "utf8"));
const baseVersion = pkg.version;

if (!/^\d+\.\d+\.\d+$/.test(baseVersion)) {
  throw new Error(
    `package.json version must be a stable X.Y.Z version before tagging, got "${baseVersion}"`,
  );
}

const remoteHeadRef = run("git", ["symbolic-ref", "--quiet", "--short", "refs/remotes/origin/HEAD"]);
const defaultBranch = remoteHeadRef.replace(/^origin\//, "");

run("git", ["fetch", "origin", defaultBranch, "--tags"]);

const headSha = run("git", ["rev-parse", "HEAD"]);
const originDefaultSha = run("git", ["rev-parse", `origin/${defaultBranch}`]);

if (!dryRun && headSha !== originDefaultSha) {
  throw new Error(
    `HEAD does not match origin/${defaultBranch}. Push the default branch first with: git push origin HEAD`,
  );
}

const escapedVersion = escapeRegExp(baseVersion);
const matchingTags = run("git", ["tag", "--list", `v${baseVersion}-map.*`, "--sort=-v:refname"])
  .split("\n")
  .filter(Boolean);

let nextSequence = 1;

if (matchingTags.length > 0) {
  const match = matchingTags[0].match(new RegExp(`^v${escapedVersion}-map\\.(\\d+)$`));
  if (!match) {
    throw new Error(`Latest tag has an unexpected format: ${matchingTags[0]}`);
  }
  nextSequence = Number(match[1]) + 1;
}

const tag = `v${baseVersion}-map.${nextSequence}`;

if (dryRun) {
  console.log(tag);
  process.exit(0);
}

run("git", ["tag", tag]);
run("git", ["push", "origin", tag]);

console.log(`Created and pushed ${tag}`);
