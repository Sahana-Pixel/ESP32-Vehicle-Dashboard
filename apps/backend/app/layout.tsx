import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "Smart Cluster — Team Docs & API",
  description: "API backend + step-by-step build/bring-up documentation for the AI-powered automotive instrument cluster",
};

const NAV = [
  ["/", "Overview"],
  ["/guide", "Physical Guide"],
  ["/commands", "Commands"],
  ["/hardware", "Hardware"],
  ["/glossary", "Glossary"],
  ["/ble", "BLE Protocol"],
  ["/troubleshooting", "Troubleshooting"],
] as const;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="topbar">
          <Link href="/" className="brand">◈ Smart Cluster Docs</Link>
          <nav>
            {NAV.map(([href, label]) => (
              <Link key={href} href={href}>{label}</Link>
            ))}
          </nav>
          <a href="/api/health" className="health-link">API health</a>
        </header>
        {children}
        <footer className="footer">
          AI-Powered Smart Automotive Instrument Cluster · Visteon student project · Work branch: <code>dev</code>
        </footer>
      </body>
    </html>
  );
}
