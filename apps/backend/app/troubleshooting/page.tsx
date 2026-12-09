import { FAQS } from "@/lib/docs-data";

export const metadata = { title: "Troubleshooting · Smart Cluster Docs" };

export default function TroubleshootingPage() {
  return (
    <main className="page">
      <h1>Troubleshooting FAQ</h1>
      <p className="lede">
        The failures this project will actually hit, in the order you&apos;ll meet them. Work
        top-down: power → display/touch → Pi services → backend → BLE/audio → sensors. If your
        symptom isn&apos;t here, check <code>/api/health</code> and the Guide step it belongs to,
        then add the new answer to this page (and <code>docs/troubleshooting.md</code>) so the next
        teammate doesn&apos;t rediscover it.
      </p>
      {FAQS.map((f) => (
        <article key={f.q} className="faq">
          <h3>{f.q}</h3>
          <p>{f.a}</p>
        </article>
      ))}
    </main>
  );
}
