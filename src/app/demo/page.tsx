import type { Metadata } from "next";
import Link from "next/link";
import { SiteNav } from "@/components/site-nav";
import { CaughtThenRevoked, Simulator, StepFlow, type Proof } from "@/components/landing-widgets";
import "../landing.css";

export const metadata: Metadata = { title: "Simulated demo · Rails Desk" };

const hash = (v: string | undefined) => (/^0x[0-9a-fA-F]{64}$/.test(v ?? "") ? v! : null);

export default function DemoPage() {
  // Real transaction hashes only, set once each one exists on Celo mainnet. Nothing is faked.
  const proofs: Proof[] = [
    { label: "Grant (cap, allowlist, expiry)", hash: hash(process.env.GRANT_TX_HASH), note: "Not sent yet" },
    { label: "Tagged payout that passed the desk", hash: hash(process.env.PAYOUT_TX_HASH), note: "Not sent yet" },
    { label: "Revoke", hash: hash(process.env.REVOKE_TX_HASH), note: "Not sent yet" },
  ];
  return (
    <div className="lp">
      <div className="wrap">
        <SiteNav home={false} />
        <div className="hero" style={{ paddingBottom: 24 }}>
          <h1 style={{ fontSize: "clamp(40px,7vw,72px)" }}>
            A changed wallet, <span>stopped before signing.</span>
          </h1>
          <p className="sub">Invoice KS-1043 says it is from Ana Ruiz and asks to be paid to a new wallet, today. The desk blocks it before the agent signs anything. Then the owner revokes the agent’s session. The contractor invoices are sample data and nothing here is sent.</p>
        </div>
        <section style={{ paddingTop: 10 }}>
          <CaughtThenRevoked proofs={proofs} />
        </section>
        <section style={{ paddingTop: 10 }}>
          <h2>The whole week, <span>step by step.</span></h2>
        </section>
        <section style={{ paddingTop: 0 }}>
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
