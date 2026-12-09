/**
 * Empty "trigger deploy" commit helper.
 *
 *   pnpm commit:paripoorna    (runs as whoever's git identity is configured)
 *   pnpm commit:sahana        (same — Sahana runs this on her machine so the
 *                              commit is genuinely authored by the repo owner
 *                              and Vercel picks the push up)
 *   node scripts/trigger-deploy.mjs <any-label>   (e.g. chaitanya, later)
 *
 * The commit is authored by the *currently configured* git identity
 * (git config user.name / user.email) — run `git config user.name` to check.
 * It creates one empty Conventional-Commits commit; push with `git push origin dev`.
 */
import { execSync } from "node:child_process";

const label = process.argv[2];
if (!label || !/^[a-z0-9][a-z0-9-]*$/i.test(label)) {
  console.error("Usage: node scripts/trigger-deploy.mjs <label>  (e.g. paripoorna | sahana)");
  process.exit(1);
}

const run = (cmd) => execSync(cmd, { encoding: "utf8" }).trim();
const name = run("git config user.name");
const email = run("git config user.email");
console.log(`Creating empty trigger commit as: ${name} <${email}>  (label: ${label})`);
if (label === "sahana" && !/Sahana-Pixel/i.test(`${name} ${email}`)) {
  console.warn(
    "WARNING: this machine is not configured as Sahana — Vercel may ignore this deploy trigger.\n" +
    "Sahana should run `pnpm commit:sahana` on her own machine (her git config) for a genuine owner commit.",
  );
}

const message = `chore(repo): trigger deploy (${label})`;
run(`git commit --allow-empty -m "${message}"`);
console.log(`Done: ${message}`);
console.log("Now push: git push origin dev");
