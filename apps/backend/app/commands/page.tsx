import { COMMANDS } from "@/lib/docs-data";
import CopyButton from "../_components/CopyButton";

export const metadata = { title: "Commands reference · Smart Cluster Docs" };

export default function CommandsPage() {
  return (
    <main className="page">
      <h1>Commands reference</h1>
      <p className="lede">
        Every terminal command the team should know, grouped by where you run it. Hit{" "}
        <strong>Copy</strong>, paste into the terminal, and read the note underneath for what it
        does and why. The only secret anywhere here is the Groq key — it lives in{" "}
        <code>apps/backend/.env.local</code> locally (or Vercel env vars), never in a command you share.
      </p>
      {COMMANDS.map((group) => (
        <section key={group.title} className="cmd-group">
          <h3>{group.title}</h3>
          <p className="muted">{group.why}</p>
          {group.commands.map((c) => (
            <div key={c.cmd} className="cmd-row">
              <div className="cmd-line">
                <pre>{c.cmd}</pre>
                <CopyButton text={c.cmd} />
              </div>
              <p>{c.note}</p>
            </div>
          ))}
        </section>
      ))}
    </main>
  );
}
