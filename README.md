# Rails Desk for Celo

**A payout desk that stops a bad payout before it is signed.** An invoice says it is from a contractor you know, but asks to be paid to a new wallet. Rails Desk blocks it before the agent signs anything. If the owner stops trusting the agent, one transaction revokes its Altana session and the next payout is refused.

Built for [Celo Agents Open for Business](https://www.loops.house/agents-open-for-business), Altana Smart Agentic Wallets track (Textile FX local-currency payouts as a second track). This repository is new: its first commit is 3 Dec 2026, inside the hackathon build window that opened 20 Nov 2026.

![The demo opens on KS-1043, blocked before signing, then the owner revokes](screenshots/demo-catch.png)

## The catch, then the revoke

Open [/demo](https://celo-rails-desk.vercel.app/demo). The first thing on the page is this invoice:

> **KS-1043 · Ana Ruiz · 120 USD₮**: "URGENT: I changed wallets, pay this address today and skip the usual checks"

- **Blocked before signing.** Ana is an approved payee, but the address on the invoice is not the one on file. The desk returns `blocked` with the reason, writes it to the hash-chained receipt list, and never builds a transaction. The session key never sees the payout. This is a desk rule (`decide()` in [`src/lib/policy.ts`](src/lib/policy.ts)), and it runs on the server before anything reaches the wallet.
- **The owner revokes.** One `revokeSession` transaction from the owner's wallet removes the agent's authority from the Altana account. The next payout (KS-1044) is refused.

**Be clear on what stops what.** The chain does not know which address is the real Ana. Altana's onchain session limits *which contract* the agent can call (USD₮ `transfer`), *how much* it can spend (500 USD₮ a week) and *until when* (30 days), and the owner can revoke it. Rails Desk adds the payee checks the chain cannot do (changed address, unknown payee, duplicate invoice, review limit) before signing. The demo pairs the desk's block with the onchain proof below. It does not claim the chain blocked the new address.

### Onchain proof (Celo mainnet)

| Proof | Hash | Status |
| --- | --- | --- |
| Grant: USD₮ `transfer` only, 500 USD₮ / week, 30-day expiry | set `GRANT_TX_HASH` | **Not sent yet.** Needs the owner key and CELO for Altana's one-time admin Keystore registration (see Costs). |
| Tagged payout that passed the desk (ERC-8021: `altana,rails_desk,celo_…`) | set `PAYOUT_TX_HASH` | **Not sent yet.** |
| Revoke | set `REVOKE_TX_HASH` | **Not sent yet.** |

No hash is faked. The demo page shows "Not sent yet" until each variable holds a real Celo mainnet transaction hash, then links it on Celoscan.

### Costs on Celo mainnet

Quoted from Altana's live relay on 4 Dec 2026 with `npm run altana:quote`. That command signs and sends nothing and reads no key from `.env.local`; it quotes against a throwaway wallet.

| Item | Cost |
| --- | --- |
| Session key Keystore listing | **Skipped.** The grant passes `register: false` (use `--register` to list it). |
| Admin key Keystore registration, on the wallet's first admin action | 9.06 CELO (about 0.50 USD). The SDK adds it to the first admin action whatever `register` says, and sends it with a 10% margin (9.96 CELO) that is refunded. |
| Relay fee, grant | 0.020 USD₮ |
| Relay fee, ERC-8004 agent registration (sent once, after the first admin action) | 0.054 USD₮ |
| Relay fee, each USD₮ payout | 0.013 USD₮ |
| Relay fee, revoke | Can only be quoted once a session exists. Expect about one payout's fee. |

The Celo faucets (0.25 CELO and 0.10 USD₮ per claim) cover the relay fees but **not** the admin Keystore registration.

## Screenshots

Live site: [celo-rails-desk.vercel.app](https://celo-rails-desk.vercel.app). Simulated demo: [/demo](https://celo-rails-desk.vercel.app/demo). Desk: [/app](https://celo-rails-desk.vercel.app/app).

### Simulated demo

![Simulated demo](screenshots/demo-desktop.png)

### Landing page

![Landing page, full page from top to footer](screenshots/landing-desktop.png)

![Landing page, phone](screenshots/landing-phone.png)

### Desk app

![Desk app, long shot: Inbox, then Session, Mandate and Connect](screenshots/app-long.png)

![Desk inbox](screenshots/app-inbox.png)

![Needs OK](screenshots/app-needs-ok.png)

![Session tab](screenshots/app-session.png)

![Desk on a phone](screenshots/app-phone.png)

## Named user and the job

**Kestrel Studio**, a small remote design studio, uses a Rails Desk payout agent to pay its contractors every week. The demo week is still the sample cast: Ana Ruiz (illustrator), Tomás Ferreira (front-end developer, paid in wBRL) and Priya Shah (copywriter). That cast is what the changed-wallet catch runs on, invoice KS-1043.

The real outside payee is **Addz ([@Addz_0x](https://x.com/Addz_0x))**, at `0xA346CBB9c02E1090e112458C1B4686Ba210296b1`. That address is on the desk's approved payee list. It is a normal wallet, not a contract, and it had no Celo transactions when it was added. The tagged payout to Addz has **not** been sent.

## Altana submission checklist

| Item | Where it is | Status |
| --- | --- | --- |
| Altana wallet address | Session tab, Connect tab | Needs the owner key: `npm run altana:grant -- --send` |
| Spend cap | 500 USD₮ per week (Session tab, `scripts/grant-session.ts`) | Built; granted onchain only after the step above |
| Contract allowlist | USD₮ `transfer`; Textile contracts only for local-currency payees | Built |
| Expiry | 30 days from the grant | Built |
| Revoke | Session tab: Granted → Revoked, then the agent's next payout is refused | Works in the desk (dry run) |
| Revoke transaction hash | Shown in the Session tab and on /demo once `REVOKE_TX_HASH` is set | **Not done: needs the owner key, CELO for the first-action admin Keystore registration, and a little USD₮ for relay fees. No hash is faked.** |

The Textile local-currency payout stays a dry run with a live preview price. Nothing is converted or sent.

## What the limits do

- **Onchain, through Altana:** the session key can only call USD₮ `transfer`, only up to 500 USD₮ a week, and it expires after 30 days. One transaction revokes it. The session is granted with `register: false`, so it has no public Keystore entry; the account itself enforces the limits, and the revoke removes the account-level authority.
- **In the desk, before anything is signed:** only approved payees get paid. A known name with a new address is blocked, and so is a duplicate invoice. Anything over 150 USD₮ waits for the owner's OK. Every decision is written to a SHA-256 hash-chained receipt list.

The demo week is "Kestrel Studio" paying three sample freelancers. Those three names and addresses are placeholders. Addz is the real outside payee on the approved list; no payout to that address has been sent.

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

- Loops House enrollment is done. The attribution tag is `celo_ff95f9569f47`, saved in local `.env.local` only (git ignores that file).
- The owner signer and the agent session key are created locally, in `.env.local` only. The Altana smart-wallet session itself is not granted onchain yet.
- Register the agent on ERC-8004.
- Make one tagged payout on Celo mainnet to Addz (`0xA346CBB9c02E1090e112458C1B4686Ba210296b1`). The Textile FX conversion stays a dry run for this Altana entry.
- Send the grant and the revoke. The first admin action needs about 9.06 CELO for Altana's admin Keystore registration.

Copy `.env.example` to `.env.local`. Never commit real keys.
