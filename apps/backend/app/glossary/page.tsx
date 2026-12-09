import { GLOSSARY } from "@/lib/docs-data";

export const metadata = { title: "Glossary & full forms · Smart Cluster Docs" };

export default function GlossaryPage() {
  return (
    <main className="page">
      <h1>Glossary &amp; full forms</h1>
      <p className="lede">
        Every abbreviation and technical term used across this project — the full form, what it
        means in plain English, and why it matters <em>here</em>. Keep this open during reviews;
        if a doc uses a term you don&apos;t recognise, it should be on this page.
      </p>
      <div className="term-grid">
        {GLOSSARY.map((t) => (
          <article key={t.term} className="term">
            <h3>{t.term}</h3>
            <span className="full">{t.full}</span>
            <p>{t.simple}</p>
            <p className="muted"><strong>Why here:</strong> {t.why}</p>
          </article>
        ))}
      </div>
    </main>
  );
}
