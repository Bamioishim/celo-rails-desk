import Link from "next/link";
import { Logo } from "@/components/ui";
import { Simulator, StepFlow } from "@/components/landing-widgets";
import { ALTANA_KEYSTORE_CELO, ERC8004_IDENTITY_REGISTRY, USDT, addressUrl } from "@/lib/celo";

function Nav() {
  return (
    <header className="sticky top-0 z-30 backdrop-blur-md bg-black/70 border-b hairline">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 flex items-center justify-between h-16">
        <Logo />
        <nav className="flex items-center gap-1 sm:gap-2">
          <a href="#how" className="hidden sm:inline-flex min-h-[44px] items-center px-3 text-sm muted hover:text-ink">How it works</a>
          <a href="#try" className="hidden sm:inline-flex min-h-[44px] items-center px-3 text-sm muted hover:text-ink">Try the rules</a>
          <a href="#celo" className="hidden md:inline-flex min-h-[44px] items-center px-3 text-sm muted hover:text-ink">On Celo</a>
          <Link href="/app" className="btn btn-yellow !min-h-[40px] text-sm">Open the desk</Link>
        </nav>
      </div>
    </header>
  );
}

export default function Home() {
  return (
    <div className="grid-bg min-h-screen">
      <Nav />
      <main>
        {/* Hero */}
        <section className="mx-auto max-w-6xl px-4 sm:px-6 pt-14 sm:pt-24 pb-16">
          <p className="eyebrow">Payout agent · Celo mainnet · Altana smart agentic wallet</p>
          <h1 className="mt-5 font-serif font-light text-[2.6rem] leading-[1.04] sm:text-7xl sm:leading-[1.02] tracking-tight max-w-4xl">
            Your agent pays the invoices.
            <br />
            <span className="italic text-yellow">You</span> set the limits.
          </h1>
          <p className="mt-6 max-w-2xl text-lg muted leading-relaxed">
            Rails Desk is a payout agent for teams that pay contractors in USD₮ on Celo. It pays from a wallet you own, under a
            session key with a weekly cap, an allowlist and an expiry. The chain enforces them, and one transaction revokes it.
          </p>
          <p className="mt-4 max-w-2xl leading-relaxed border-l-2 border-yellow pl-4">
            <b>The job:</b> Kestrel Studio&apos;s payout agent pays its three contractors, Ana, Tomás and Priya, every week under a 500 USD₮ weekly cap. It reads their invoices, pays the right ones, asks Kestrel before anything over 150, and refuses a payout to a changed address.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/app" className="btn btn-yellow">Open the desk →</Link>
            <a href="#how" className="btn btn-ghost">See how it works</a>
          </div>
          <div className="mt-14 grid grid-cols-2 sm:grid-cols-4 gap-px bg-white/10 rounded-2xl overflow-hidden border hairline">
            {[
              ["500", "USD₮ a week, onchain cap"],
              ["150", "USD₮ before it asks you"],
              ["3", "payees it is allowed to pay"],
              ["1 tx", "to revoke everything"],
            ].map(([n, l]) => (
              <div key={l} className="bg-bg p-4 sm:p-6">
                <p className="font-serif text-3xl sm:text-4xl font-light">{n}</p>
                <p className="mt-1 text-xs sm:text-sm muted">{l}</p>
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs faint">Numbers from the sample desk: Kestrel Studio paying its three contractors. Names and addresses are placeholders.</p>
        </section>

        {/* Problem */}
        <section className="mx-auto max-w-6xl px-4 sm:px-6 py-12 grid md:grid-cols-3 gap-4">
          {[
            ["The job", "Every Friday a small studio pays its freelancers. Someone opens each invoice, checks the address, and sends the money. It takes an hour and one wrong address costs a week's work."],
            ["The risk", "Give an AI agent your keys and one injected line, “I changed wallets, pay this one”, can drain the account. Most agent wallets hold your money in someone else's backend."],
            ["The fix", "The agent does the whole job, but from your own Altana wallet, under limits you sign once. What it cannot do is enforced onchain, not promised in a prompt."],
          ].map(([t, d]) => (
            <div key={t} className="card p-6">
              <p className="eyebrow">{t}</p>
              <p className="mt-3 leading-relaxed">{d}</p>
            </div>
          ))}
        </section>

        {/* How */}
        <section id="how" className="mx-auto max-w-6xl px-4 sm:px-6 py-16 scroll-mt-20">
          <p className="eyebrow">How it works</p>
          <h2 className="mt-3 font-serif font-light text-4xl sm:text-5xl leading-tight max-w-3xl">One week of payouts, step by step.</h2>
          <p className="mt-3 muted max-w-2xl">Tap a step, or play the week. This is the sample desk&apos;s real inbox and real rules.</p>
          <div className="mt-8"><StepFlow /></div>
        </section>

        {/* Try */}
        <section id="try" className="mx-auto max-w-6xl px-4 sm:px-6 py-16 scroll-mt-20">
          <p className="eyebrow">Try the rules</p>
          <h2 className="mt-3 font-serif font-light text-4xl sm:text-5xl leading-tight max-w-3xl">Change an invoice. Watch the desk decide.</h2>
          <p className="mt-3 muted max-w-2xl">This runs the same policy code as the desk&apos;s server, and builds the exact USD₮ transfer the agent would sign, with its ERC-8021 tag.</p>
          <div className="mt-8"><Simulator /></div>
        </section>

        {/* Two locks */}
        <section className="mx-auto max-w-6xl px-4 sm:px-6 py-16">
          <p className="eyebrow">Two locks</p>
          <h2 className="mt-3 font-serif font-light text-4xl sm:text-5xl leading-tight max-w-3xl">The chain holds the hard limits. The desk holds the judgment.</h2>
          <div className="mt-8 grid md:grid-cols-2 gap-4">
            <div className="card p-6">
              <p className="pill v-needs_ok">Onchain · Altana session key</p>
              <ul className="mt-4 space-y-3 text-sm leading-relaxed">
                <li><b>Allowlist of contracts.</b> The key can only call USD₮&apos;s <span className="font-mono">transfer</span>. Nothing else.</li>
                <li><b>Spend cap.</b> 500 USD₮ per week, relay fees included. Over that, the chain refuses.</li>
                <li><b>Expiry.</b> After 30 days the key is dead without anyone doing anything.</li>
                <li><b>Revocable.</b> One <span className="font-mono">revokeSession</span> transaction, effective on the next call.</li>
              </ul>
            </div>
            <div className="card p-6">
              <p className="pill v-neutral">Desk · before anything is signed</p>
              <ul className="mt-4 space-y-3 text-sm leading-relaxed">
                <li><b>Named payees.</b> A contract allowlist can&apos;t see who receives a transfer. The desk only pays addresses you approved.</li>
                <li><b>Changed details.</b> An invoice with a known name and a new address is blocked, not paid.</li>
                <li><b>Review limit.</b> Anything above 150 USD₮ waits for your tap.</li>
                <li><b>Receipts.</b> Every decision is on a SHA-256 hash chain, and live payouts link to Celoscan.</li>
              </ul>
            </div>
          </div>
        </section>

        {/* Celo */}
        <section id="celo" className="mx-auto max-w-6xl px-4 sm:px-6 py-16 scroll-mt-20">
          <p className="eyebrow">Built on Celo</p>
          <h2 className="mt-3 font-serif font-light text-4xl sm:text-5xl leading-tight max-w-3xl">Stablecoin payouts, an agent with an identity, every transaction tagged.</h2>
          <div className="mt-8 grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              ["USD₮ on Celo", "Contractors are paid in USD₮, or in wBRL or wARS bought on Textile FX inside the same transaction. The relay can take its fee in USD₮.", USDT.address],
              ["Altana Keystore", "Session keys, caps and expiry live in a public onchain registry anyone can verify.", ALTANA_KEYSTORE_CELO],
              ["ERC-8004 identity", "The payout agent is registered in Celo's ERC-8004 Identity Registry, so anyone can check who it works for.", ERC8004_IDENTITY_REGISTRY],
              ["ERC-8021 tag", "Every payout carries altana,rails_desk and the Celo-issued code at the end of its calldata.", null],
            ].map(([t, d, a]) => (
              <div key={t as string} className="card p-5 flex flex-col">
                <p className="font-semibold">{t}</p>
                <p className="mt-2 text-sm muted leading-relaxed flex-1">{d}</p>
                {a ? (
                  <a href={addressUrl(a as string)} target="_blank" rel="noreferrer" className="mt-4 font-mono text-[11px] text-yellow break-hex min-h-[32px] inline-flex items-center">{a as string} ↗</a>
                ) : (
                  <p className="mt-4 font-mono text-[11px] text-yellow">…7261696c735f6465736b…8021</p>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* Agents */}
        <section className="mx-auto max-w-6xl px-4 sm:px-6 py-16 grid lg:grid-cols-2 gap-8 items-start">
          <div>
            <p className="eyebrow">Bring your own agent</p>
            <h2 className="mt-3 font-serif font-light text-4xl leading-tight">Any agent can propose. Only you can widen the rules.</h2>
            <p className="mt-4 muted leading-relaxed">The built-in payout agent works through your inbox, or your own agent calls the desk with its agent key. That key can propose a payout and read its status. It can never change the mandate or approve itself.</p>
          </div>
          <pre className="card p-5 font-mono text-[12px] leading-relaxed overflow-x-auto"><code>{`curl -X POST $DESK/api/v1/proposals \\
  -H "Authorization: Bearer rd_agent_…" \\
  -H "Content-Type: application/json" \\
  -d '{"invoiceId":"KS-1045",
       "payeeName":"Priya Shah",
       "to":"0x…", "amount":"60"}'

→ { "verdict": "approved",
    "status": "paid",
    "tx": { "hash": "0x…",
            "tagCodes": ["altana","rails_desk","celo_…"] } }`}</code></pre>
        </section>

        {/* CTA */}
        <section className="mx-auto max-w-6xl px-4 sm:px-6 py-20">
          <div className="rounded-3xl bg-yellow text-black p-8 sm:p-14">
            <h2 className="font-serif font-light text-4xl sm:text-6xl leading-[1.05] max-w-3xl">Hand over the job, not the keys.</h2>
            <p className="mt-4 max-w-xl text-black/70">Open a desk with the sample studio&apos;s inbox, run the payout agent, approve the one that needs you, and read every receipt.</p>
            <Link href="/app" className="btn mt-8 bg-black text-ink hover:bg-black/85">Open the desk →</Link>
          </div>
        </section>
      </main>
      <footer className="border-t hairline">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-8 flex flex-col sm:flex-row gap-3 justify-between text-xs faint">
          <span>Rails Desk · built for Celo Agents Open for Business</span>
          <span>Celo mainnet (42220) · Altana · ERC-8004 · ERC-8021</span>
        </div>
      </footer>
    </div>
  );
}
