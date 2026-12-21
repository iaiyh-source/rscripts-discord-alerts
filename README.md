# Rscripts → Discord launch alerts

This repository contains the Cloudflare Worker for one-minute polling of the Rscripts API.

## Cloudflare setup (one-time)
1. Create a free account at https://dash.cloudflare.com/ and open **Workers & Pages**.
2. Create a Worker named `rscripts-discord-alerts`.
3. Replace its starter code with the complete contents of `cloudflare-worker.js` in this repository, then deploy.
4. In the Worker, open **Settings → Bindings** and add a **KV namespace** binding:
   - Variable name: `RSCRIPTS_STATE`
   - Create a new namespace, for example `rscripts-alert-state`.
5. In **Settings → Variables and Secrets**, add these as encrypted secrets:
   - `RSCRIPTS_API_KEY` — your Rscripts API key
   - `DISCORD_WEBHOOK_URL` — your Discord channel webhook URL
6. Open **Settings → Triggers → Cron Triggers**, add the expression `* * * * *`, and save.
7. Check **Logs** after the next minute. The first execution initializes the baseline without sending old listings.

## Behavior
- Checks every minute using Cloudflare Cron Triggers.
- Sends rich Discord embeds for newly listed verified, keyless scripts.
- Stores seen IDs in Cloudflare KV to prevent duplicates.
- Does not need your phone or computer to remain online.

## Free-plan notes
Cloudflare Workers Free currently allows 100,000 requests per day and supports Cron Triggers. This Worker makes one scheduled request per minute (1,440/day), plus the Rscripts API and Discord requests. Cloudflare can change plan limits; confirm current limits in its dashboard.

Never commit API keys or webhook URLs to this repository. Store them as encrypted Worker secrets.
