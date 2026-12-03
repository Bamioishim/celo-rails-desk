import type { Metadata } from "next";
import Link from "next/link";
import { SiteNav } from "@/components/site-nav";
import { Simulator, StepFlow } from "@/components/landing-widgets";
import "../landing.css";

export const metadata: Metadata = { title: "Simulated demo · Rails Desk" };

export default function DemoPage() {
  return (
    <div className="lp">
      <div className="wrap">
        <SiteNav home={false} />
        <div className="hero" style={{ paddingBottom: 24 }}>
          <h1 style={{ fontSize: "clamp(40px,7vw,72px)" }}>
            One week of payouts, <span>step by step.</span>
          </h1>
          <p className="sub">Kestrel Studio’s sample inbox and real rules. Nothing here is sent: it is a walkthrough of how the payout agent decides.</p>
        </div>
        <section style={{ paddingTop: 10 }}>
          <StepFlow />
        </section>
        <section style={{ paddingTop: 10 }} id="try">
          <h2>Change an invoice. <span>Watch the desk decide.</span></h2>
          <p className="lead">This runs the same policy code as the desk’s server, and builds the exact USD₮ transfer the agent would sign, with its ERC-8021 tag.</p>
          <div style={{ marginTop: 40 }}><Simulator /></div>
        </section>
        <section style={{ paddingTop: 10 }}>
          <div className="cta">
            <h2>Ready to use it <span style={{ color: "#a79f92" }}>for real?</span></h2>
            <p className="lead">Open a desk with the same inbox, run the payout agent and revoke the session yourself.</p>
            <div className="ctas"><Link href="/app" className="btn">Open the app</Link><Link href="/" className="btn out">Back to the overview</Link></div>
          </div>
          <footer><span>Rails Desk · built for Celo Agents Open for Business</span><span>Celo mainnet · Altana · ERC-8004 · ERC-8021</span></footer>
        </section>
      </div>
    </div>
  );
}
