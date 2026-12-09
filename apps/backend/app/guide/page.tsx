import Checklist from "../_components/Checklist";

export const metadata = { title: "Physical step-by-step guide · Smart Cluster Docs" };

export default function GuidePage() {
  return (
    <main className="page">
      <h1>Physical build &amp; bring-up guide</h1>
      <p className="lede">
        The exact order to turn this repo into a demonstrable vehicle cluster. Each step says{" "}
        <em>what</em> to do, <em>why</em> it comes at that point, and <em>how you know it worked</em>.
        Tick steps off as you verify them on real hardware (saved in this browser). Do not skip
        ahead: every later step assumes the earlier &quot;Done when&quot; is true.
      </p>
      <Checklist />
      <p className="muted">
        Long-form companions: <code>docs/raspberry-pi-setup.md</code>, <code>docs/esp32-setup.md</code>,{" "}
        <code>docs/simulation.md</code> in the repo contain the same steps with full terminal transcripts.
      </p>
    </main>
  );
}
