import Link from "next/link";
import { SiteNav } from "@/components/site-nav";
import "./landing.css";

export default function Home() {
  return (
    <div className="lp">
      <div className="wrap">
        <SiteNav />
        <div className="hero" id="about">
          <h1>
            Your agent proposes.<span>Your rails decide.</span>
          </h1>
          <p className="sub">
            Kestrel Studio’s payout agent pays its three contractors in USD₮ on Celo, from a wallet the studio owns, under a 500 USD₮ weekly cap. Every payout is checked first, then recorded as a receipt.
          </p>
          <div className="ctas">
            <Link href="/demo" className="btn dark">Try the simulated demo</Link>
            <Link href="/app" className="btn out">Open the app</Link>
          </div>
          <p className="note">The demo is a walkthrough. The app is the real working product.</p>
        </div>
      </div>

      <div className="stage">
        <div className="bg" />
        <div className="cut"><i /></div>
        <div className="wrap">
          <div className="shot">
            <div className="bar"><b /><b /><b /><span>railsdesk / kestrel studio / control room</span></div>
            <div className="app">
              <div className="side"><div className="on">Inbox</div><div>Needs OK · 1</div><div>Payouts</div><div>Session</div><div>Mandate</div><div>Connect</div></div>
              <div className="main">
                <div className="hd">
                  <div><small>Working for</small><h3>Kestrel Studio</h3></div>
                  <div className="cap">210<span style={{ color: "#9a9388", fontSize: 18 }}> / 500</span><s>USD₮ used this week</s></div>
                </div>
                <div className="meter"><i /></div>
                <div className="row"><div>Ana Ruiz · 120 USD₮<p>On your list, under the 150 review limit.</p></div><span className="tag ok">Approved</span></div>
                <div className="row"><div>Tomás Ferreira · 240 USD₮ → wBRL<p>Above your 150 review limit. Textile FX dry run: about 1,363 wBRL.</p></div><span className="tag rev">Needs your OK</span></div>
                <div className="row"><div>“Ana Ruiz”, new wallet · 120 USD₮<p>Address is not the one on file. Blocked.</p></div><span className="tag no">Blocked</span></div>
                <div className="row"><div>Priya Shah · 90 USD₮<p>On your list, under the 150 review limit.</p></div><span className="tag ok">Approved</span></div>
                <div className="sess"><span><b>Altana session</b> granted</span><span>Cap <b>500 USD₮ / week</b></span><span>Allowlist <b>USD₮ transfer</b></span><span>Expiry <b>30 days</b></span><span>Revocable <b>1 tx</b></span></div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="wrap">
        <section id="features">
          <h2>Room to work, <span>not the keys.</span></h2>
          <p className="lead">The agent does the whole payout job. What it can spend, who it can pay and how long it can act are set by you and enforced by the chain.</p>
          <div className="feats">
            <div className="feat"><svg viewBox="0 0 24 24"><path d="M12 3l7 3v5c0 5-3.5 8-7 9-3.5-1-7-4-7-9V6z" /><path d="M9 12l2 2 4-4" /></svg><h3>Checks every payout</h3><p>Each invoice is tested against your payee list, duplicates and weekly cap before anything is signed.</p></div>
            <div className="feat"><svg viewBox="0 0 24 24"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" /><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" /></svg><h3>Limits who gets paid</h3><p>Only approved payees pass. A known name with a new address is blocked.</p></div>
            <div className="feat"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><path d="M12 8v5M12 16h.01" /></svg><h3>Asks you when it matters</h3><p>Anything over the 150 USD₮ review limit waits for your tap.</p></div>
            <div className="feat"><svg viewBox="0 0 24 24"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" /><path d="M9 8h6M9 12h6" /></svg><h3>Records every decision</h3><p>Approved, held or blocked, each outcome is a hash-chained receipt.</p></div>
          </div>
        </section>

        <section id="how" style={{ paddingTop: 20 }}>
          <h2>How it works, <span>from grant to revoke.</span></h2>
          <div className="how">
            <div><h4>Grant</h4><p>Kestrel signs one Altana session: USD₮ transfer only, 500 a week, 30 days.</p></div>
            <div><h4>Read</h4><p>The agent reads this week’s four invoices, 570 USD₮ in total.</p></div>
            <div><h4>Check</h4><p>Each gets a verdict: approved, needs your OK, or blocked.</p></div>
            <div><h4>Pay</h4><p>Approved invoices are paid on Celo, in USD₮ or wBRL via Textile FX.</p></div>
            <div><h4>Revoke</h4><p>One transaction ends the session. The next payout is refused.</p></div>
          </div>
        </section>

        <section id="try" style={{ paddingTop: 20 }}>
          <h2>See it, then <span>use it.</span></h2>
          <div className="entry">
            <div className="card">
              <h3>Simulated demo</h3>
              <p>Change an invoice, the review limit or the session state and watch the desk decide. Nothing is sent.</p>
              <div className="demo">
                <div className="r"><span>Tomás Ferreira · 240</span><span className="tag rev">Needs your OK</span></div>
                <div className="r"><span>New wallet · 120</span><span className="tag no">Blocked</span></div>
                <div className="r"><span>Session revoked</span><span className="tag no">Refused</span></div>
              </div>
              <Link href="/demo" className="btn dark">Try the simulated demo</Link>
            </div>
            <div className="card">
              <h3>The real app</h3>
              <p>Open a desk with Kestrel’s inbox, run the payout agent, approve the one that needs you, read every receipt and revoke the session.</p>
              <div className="demo">
                <div className="r"><span>Altana wallet</span><span style={{ color: "#9a9388" }}>granted by the owner</span></div>
                <div className="r"><span>Textile FX</span><span style={{ color: "#9a9388" }}>dry run, live prices</span></div>
                <div className="r"><span>Receipts</span><span style={{ color: "#3b7a4a" }}>chain intact</span></div>
              </div>
              <Link href="/app" className="btn out">Open the app</Link>
            </div>
          </div>
        </section>

        <section id="questions" style={{ paddingTop: 20 }}>
          <h2>Questions, <span>answered.</span></h2>
          <div className="faq">
            <details><summary>Does the agent ever hold my keys?</summary><p>No. The agent signs with an Altana session key. The chain only lets that key call USD₮ transfer, up to the weekly cap, until the expiry. You can revoke it in one transaction.</p></details>
            <details><summary>Is the money real in the demo?</summary><p>The simulated demo moves nothing. The app runs in dry run until the owner grants a real session: it builds and tags each payout exactly as it would be sent, but sends nothing.</p></details>
            <details><summary>How does a payee get paid in wBRL?</summary><p>After an invoice is approved, the agent can buy wBRL or wARS with the approved USD₮ on Textile FX and send it on, in one Celo transaction. Today that path shows a live Textile price as a dry run.</p></details>
            <details><summary>What stops a changed payout address?</summary><p>The desk only pays addresses you approved. An invoice with a known name but a new address is blocked, not paid.</p></details>
          </div>
        </section>

        <section style={{ paddingTop: 10 }}>
          <div className="cta">
            <h2>Hand over the job, <span style={{ color: "#a79f92" }}>not the keys.</span></h2>
            <p className="lead">Rails Desk for Celo · Altana smart agentic wallet · USD₮ and Textile FX.</p>
            <div className="ctas">
              <Link href="/demo" className="btn">Try the simulated demo</Link>
              <Link href="/app" className="btn out">Open the app</Link>
            </div>
          </div>
          <footer>
            <span>Rails Desk · built for Celo Agents Open for Business</span>
            <span>Celo mainnet · Altana · ERC-8004 · ERC-8021</span>
          </footer>
        </section>
      </div>
    </div>
  );
}
