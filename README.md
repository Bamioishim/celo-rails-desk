# Rails Desk for Celo

A payout agent for small teams that pay contractors in USD₮ on Celo. The agent pays from a wallet the owner keeps, using a session key the owner grants once.

Built for [Celo Agents Open for Business](https://www.loops.house/agents-open-for-business), Altana Smart Agentic Wallets track. This repository is new: its first commit is 3 Dec 2026, inside the hackathon build window that opened 20 Nov 2026.

## What the limits do

- **Onchain, through Altana:** the session key can only call USD₮ `transfer`, only up to 500 USD₮ a week, and it expires after 30 days. One transaction revokes it.
- **In the desk, before anything is signed:** only approved payees get paid. A known name with a new address is blocked, and so is a duplicate invoice. Anything over 150 USD₮ waits for the owner's OK. Every decision is written to a SHA-256 hash-chained receipt list.

The sample desk is "Kestrel Studio" paying three freelancers. Those names and addresses are placeholders and are labeled as sample data.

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

1. Create a public GitHub repo and push this history. Do not reuse the older `rails-desk` repo.
2. Enroll on Loops House to get the `celo_…` attribution code, then set `CELO_ATTRIBUTION_CODE`.
3. Create the Altana wallet and session. Keep `OWNER_PRIVATE_KEY` and `AGENT_SESSION_KEY` in `.env.local` only.
4. Register the agent on ERC-8004.
5. Make one tagged payout on Celo mainnet to a person outside the team.
6. Replace the sample studio with a real named user.

Copy `.env.example` to `.env.local`. Never commit real keys.
