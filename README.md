# Rscripts → Discord Alerts

This repository runs **two independent Rscripts monitors** with GitHub Actions. They run in the cloud; your phone and computer do not need to stay online.

## Alerts

| Workflow | Filters | Discord destination | Schedule |
|---|---|---|---|
| **Rscripts Alerts** | No key system + verified creators only | `DISCORD_WEBHOOK_URL` | Every 5 minutes |
| **Rscripts Keyless All-Creators Alerts** | No key system + verified and unverified creators | `DISCORD_WEBHOOK_URL_ALL` | Every 5 minutes |

Both sort newest first and maintain separate seen-ID state files, so the two monitors do not share duplicate history.

## How it works

- GitHub Actions runs the relevant Python script on its schedule.
- Each script requests the newest matching keyless listings from the Rscripts API.
- New listings are sent as rich Discord embeds to that workflow's configured webhook.
- Previously seen listings are skipped.
- On its first run, each monitor records a baseline and **does not send existing listings**.
- Scheduled runs may be delayed by GitHub; five minutes is the configured interval, not a guaranteed exact delivery time.

## Setup and secrets

Repository → **Settings → Secrets and variables → Actions**.

Create these repository secrets:

| Secret name | Purpose |
|---|---|
| `RSCRIPTS_API_KEY` | Rscripts API authentication, used by both monitors |
| `DISCORD_WEBHOOK_URL` | Webhook for the original verified-only alert channel |
| `DISCORD_WEBHOOK_URL_ALL` | Webhook for the second all-creators alert channel |

Keep these values private. Never commit API keys or webhook URLs to the repository or share them in screenshots.

## Run or troubleshoot manually

1. Open the repository's **Actions** tab.
2. Select **Rscripts Alerts** or **Rscripts Keyless All-Creators Alerts**.
3. Choose **Run workflow** to start that monitor manually.
4. Open the run to inspect its steps and logs.

A green successful run means the script completed. To confirm notifications, inspect the step named **Check Rscripts and notify Discord** and its log output. A baseline message means the monitor initialized or reinitialized without sending old listings.

## Files

- `bot.py` — original verified-only monitor.
- `bot_no_key_all.py` — second monitor for all creators.
- `.github/workflows/rscripts-alerts.yml` — original five-minute workflow.
- `.github/workflows/rscripts-keyless-all-creators.yml` — second five-minute workflow.
- `seen.json` — original monitor's duplicate-protection state.
- `seen_no_key_all.json` — second monitor's duplicate-protection state.
- `requirements.txt` — Python dependencies.

The Cloudflare Worker file in this repository is not required for the current GitHub Actions setup.

## Security

Both monitors use GitHub repository secrets for credentials. Do not paste webhook URLs or API keys into issues, commits, chat messages, or screenshots. If a webhook URL is exposed, regenerate it in Discord.
