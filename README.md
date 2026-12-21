# Rscripts → Discord launch alerts

Polls the official Rscripts API every five minutes and posts a rich Discord embed for newly listed scripts matching:
- `sort=newest`
- `noKeySystem=true`
- `verifiedOnly=true`

The first run creates a baseline and **does not announce old listings**. Later runs announce only unseen script IDs.

## Requirements
- A Rscripts API key from https://rscripts.net/dashboard/api
- A Discord channel webhook URL
- A public GitHub repository with GitHub Actions enabled

## Setup
1. Add the two repository secrets listed below under **Settings → Secrets and variables → Actions**:
   - `RSCRIPTS_API_KEY` — your Rscripts API key
   - `DISCORD_WEBHOOK_URL` — your Discord channel webhook URL
2. Open **Actions**, enable workflows if GitHub asks, and run **Rscripts Discord Alerts** once using **Run workflow**. This initializes the baseline without posting old listings.
3. The scheduled workflow then checks every five minutes.

## Cost and reliability
- GitHub-hosted Actions runs in the cloud; your computer does not need to stay on.
- Standard GitHub-hosted runner usage is free for public repositories.
- GitHub may delay scheduled runs during high load. Public-repository schedules can be disabled after 60 days without repository activity; check the Actions page periodically.
- Rscripts requires an API key for all `/v1` endpoints. API key availability/pricing is controlled by Rscripts.
- This is polling, not a guaranteed real-time feed; alerts may arrive several minutes after publication.

Never put either secret in source code or share it in chat.
