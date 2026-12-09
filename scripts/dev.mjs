/**
 * Root `pnpm dev`: starts backend (Next.js :8080), dashboard (:5173) and
 * simulator (:5174) in parallel. Cross-platform (no shell helpers).
 * Ctrl+C stops all children.
 */
import { spawn } from "node:child_process";

const isWin = process.platform === "win32";
const pnpm = isWin ? "pnpm.cmd" : "pnpm";

const jobs = [
  { name: "backend", args: ["--filter", "@cluster/backend", "run", "dev"] },
  { name: "dashboard", args: ["--filter", "@cluster/dashboard", "run", "dev"] },
  { name: "simulator", args: ["--filter", "@cluster/simulator", "run", "dev"] },
];

const children = jobs.map(({ name, args }) => {
  const child = spawn(pnpm, args, { stdio: ["ignore", "pipe", "pipe"], shell: isWin });
  child.stdout.on("data", (d) => process.stdout.write(`[${name}] ${d}`));
  child.stderr.on("data", (d) => process.stderr.write(`[${name}] ${d}`));
  child.on("exit", (code) => {
    if (code !== null && code !== 0) console.error(`[${name}] exited with code ${code}`);
  });
  return child;
});

const stop = () => {
  for (const c of children) if (!c.killed) c.kill("SIGINT");
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
