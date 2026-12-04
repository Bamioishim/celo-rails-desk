# Rails Desk for Celo

A payout agent for small teams that pay contractors in USD₮ on Celo. The agent pays from a wallet the owner keeps, using a session key the owner grants once.

Built for [Celo Agents Open for Business](https://www.loops.house/agents-open-for-business), Altana Smart Agentic Wallets and Stablecoin Corridors (Textile FX) tracks. This repository is new: its first commit is 3 Dec 2026, inside the hackathon build window that opened 20 Nov 2026.


## Screenshots

Live site: [celo-rails-desk.vercel.app](https://celo-rails-desk.vercel.app). Simulated demo: [/demo](https://celo-rails-desk.vercel.app/demo). Desk: [/app](https://celo-rails-desk.vercel.app/app).

### Landing page

![Landing page, desktop](screenshots/landing-desktop.png)

![Landing page, phone](screenshots/landing-phone.png)

### Simulated demo

![Simulated demo](screenshots/demo-desktop.png)

### Desk app

![Desk inbox](screenshots/app-inbox.png)

![Needs OK](screenshots/app-needs-ok.png)

![Session tab](screenshots/app-session.png)

![Desk on a phone](screenshots/app-phone.png)

## Named user and the job

**Kestrel Studio**, a small remote design studio, uses a Rails Desk payout agent to pay its three contractors every week: Ana Ruiz (illustrator), Tomás Ferreira (front-end developer, paid in wBRL) and Priya Shah (copywriter). The agent works from Kestrel's Altana smart agentic wallet under a **500 USD₮ weekly cap**, a contract allowlist and a 30-day expiry. The studio and the payee addresses are sample data until a real studio is connected.

## Altana submission checklist

| Item | Where it is | Status |
| --- | --- | --- |
| Altana wallet address | Session tab, Connect tab | Needs the owner key: `npm run altana:grant -- --send` |
| Spend cap | 500 USD₮ per week (Session tab, `scripts/grant-session.ts`) | Built; granted onchain only after the step above |
| Contract allowlist | USD₮ `transfer`; Textile contracts only for local-currency payees | Built |
| Expiry | 30 days from the grant | Built |
| Revoke | Session tab: Granted → Revoked, then the agent's next payout is refused | Works in the desk (dry run) |
| Revoke transaction hash | Shown in the Session tab once `REVOKE_TX_HASH` is set | **Not done: needs the owner key and a little USD₮ for fees. No hash is faked.** |

The Textile local-currency payout stays a dry run with a live preview price. Nothing is converted or sent.

## What the limits do

- **Onchain, through Altana:** the session key can only call USD₮ `transfer`, only up to 500 USD₮ a week, and it expires after 30 days. One transaction revokes it.
- **In the desk, before anything is signed:** only approved payees get paid. A known name with a new address is blocked, and so is a duplicate invoice. Anything over 150 USD₮ waits for the owner's OK. Every decision is written to a SHA-256 hash-chained receipt list.

The sample desk is "Kestrel Studio" paying three freelancers. Those names and addresses are placeholders and are labeled as sample data.

## Local-currency payouts (Textile FX)

A payee can be paid in **wBRL** (Brazilian real) or **wARS** (Argentine peso) instead of USD₮. In the sample desk, Tomás is paid in wBRL. After an invoice is approved, the agent sends one Altana batch, which is a single Celo transaction:

1. `USD₮.approve(spender, takerPays)`: exactly the quoted amount, to the spender Textile's approval names (the LimitOrderReactor `0xa9AA0a64769cBed4d3B1Ceb4Df01CdE915C235b3` or the VaultOrderExecutor `0x01b006d5c687bde182aa36F542f1f014144742e2`).
2. `transactions.swap` from Textile's v2 RFQ `/rfq/request` (USD₮ → wBRL/wARS), with our ERC-8021 tag appended.
3. `wBRL.transfer(payee, buyAmount)` (or wARS), which Altana also tags.

The desk refuses a firm quote if any address in it is not in Textile's [address book](https://docs.textilecredit.com/protocol/address-book), if it would spend more USD₮ than the approved invoice, if the price moved more than 1% from the preview, or if it is about to expire. USD₮ leaving the wallet is the invoice amount, so the weekly cap still applies. `npm run altana:grant` adds only these calls to the session: USD₮ `approve`, the two Textile contracts, and `transfer` on the local token. It also sets a weekly cap on the local token at what the USD₮ cap buys today, plus 10%.

**Dry run (default):** the price is a real, live Textile `/rfq/preview` for Celo mainnet, which needs no key and reserves nothing. The swap call is shown as a placeholder, because firm quotes are only requested when sending. Try `npm run textile:quote -- 240 wBRL`.

**Live:** needs `TEXTILE_API_KEY` (a Textile partner key). The smart wallet cannot sign Textile's EOA proof of control, so the partner key is what binds the quote to the taker.

## Storage

On Vercel the desk uses Upstash Redis when `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` work. If Redis fails, for example with a wrong password, each instance falls back to `/tmp`. Every response then carries an AES-256-GCM sealed copy of the caller's desk, which the browser sends back, so a different instance can restore it. This is fine for a demo but not a database: two browsers using the same desk can overwrite each other, and an outside agent calling the API without the `X-Desk-Snapshot` header may hit an instance that has never seen the desk. Connect a working Redis for durable desks.

## Run locally

```bash
npm install
npm run build
npm start
```

Open http://localhost:3107 for the landing page, and http://localhost:3107/app for the desk.

```bash
npm test
npm run typecheck
```

## Still needed before submission

2. Enroll on Loops House to get the `celo_…` attribution code, then set `CELO_ATTRIBUTION_CODE`.
3. Create the Altana wallet and session. Keep `OWNER_PRIVATE_KEY` and `AGENT_SESSION_KEY` in `.env.local` only.
4. Register the agent on ERC-8004.
5. Make one tagged payout on Celo mainnet to a person outside the team, plus one tagged Textile FX conversion (USD₮ → wBRL or wARS) paid to a recipient outside the team. This needs `TEXTILE_API_KEY`.
6. Replace the sample studio with a real named user.

Copy `.env.example` to `.env.local`. Never commit real keys.
