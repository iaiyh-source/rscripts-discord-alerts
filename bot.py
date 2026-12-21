#!/usr/bin/env python3
"""Poll Rscripts for new verified, keyless scripts and post Discord embeds."""
from __future__ import annotations

import json
import os
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import quote

import requests

API_URL = "https://api.rscripts.net/v1/scripts"
STATE_FILE = Path("seen.json")
LIMIT = 48
MAX_SEEN = 5000


def required_env(name: str) -> str:
    value = os.getenv(name, "").strip()
    if not value:
        raise RuntimeError(f"Missing required environment variable: {name}")
    return value


def load_state() -> dict:
    if not STATE_FILE.exists():
        return {"initialized": False, "ids": []}
    try:
        data = json.loads(STATE_FILE.read_text(encoding="utf-8"))
        return {
            "initialized": bool(data.get("initialized", False)),
            "ids": [str(item) for item in data.get("ids", [])],
        }
    except (json.JSONDecodeError, OSError) as exc:
        raise RuntimeError(f"Could not read {STATE_FILE}: {exc}") from exc


def save_state(seen: set[str], initialized: bool = True) -> None:
    payload = {
        "initialized": initialized,
        "ids": sorted(seen)[-MAX_SEEN:],
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }
    STATE_FILE.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")


def script_key(script: dict) -> str:
    return str(script.get("id") or script.get("slug") or "").strip()


def script_url(script: dict) -> str:
    slug = str(script.get("slug") or "").strip()
    if slug:
        return f"https://rscripts.net/script/{quote(slug, safe='')}"
    return "https://rscripts.net/scripts"


def discord_embed(script: dict) -> dict:
    game = script.get("game") or {}
    creator = script.get("creator") or {}
    risk = script.get("risk") or {}
    title = str(script.get("title") or "New Rscripts listing")
    if len(title) > 256:
        title = title[:253] + "..."

    fields = [
        {"name": "Creator", "value": str(creator.get("username") or "Unknown")[:1024], "inline": True},
        {"name": "Game", "value": str(game.get("title") or "Unknown")[:1024], "inline": True},
        {"name": "Verified creator", "value": "Yes" if creator.get("isVerified") else "No", "inline": True},
        {"name": "Key system", "value": "No", "inline": True},
    ]

    created = script.get("createdAt")
    timestamp = None
    if created:
        try:
            timestamp = datetime.fromisoformat(str(created).replace("Z", "+00:00")).astimezone(timezone.utc).isoformat()
        except ValueError:
            timestamp = None

    embed = {
        "title": title,
        "url": script_url(script),
        "description": str(script.get("description") or "A new script was published on Rscripts.")[:4000],
        "color": 0x5865F2,
        "fields": fields,
        "footer": {"text": "Rscripts • New verified, keyless listing"},
    }
    if timestamp:
        embed["timestamp"] = timestamp

    image = script.get("imageUrl") or game.get("thumbnailUrl")
    if image and str(image).startswith("https://"):
        embed["thumbnail"] = {"url": str(image)}

    if risk.get("level"):
        fields.append({
            "name": "Rscripts risk screening",
            "value": str(risk.get("level"))[:1024],
            "inline": True,
        })
    return embed


def main() -> int:
    api_key = required_env("RSCRIPTS_API_KEY")
    webhook = required_env("DISCORD_WEBHOOK_URL")
    state = load_state()
    seen = set(state["ids"])

    response = requests.get(
        API_URL,
        headers={"Authorization": f"Bearer {api_key}", "Accept": "application/json"},
        params={
            "sort": "newest",
            "noKeySystem": "true",
            "verifiedOnly": "true",
            "limit": LIMIT,
            "page": 1,
        },
        timeout=30,
    )
    response.raise_for_status()
    body = response.json()
    if not isinstance(body, dict) or not body.get("success"):
        raise RuntimeError(f"Rscripts API returned an unsuccessful response: {body}")

    scripts = body.get("data") or []
    if not isinstance(scripts, list):
        raise RuntimeError(f"Unexpected Rscripts API data format: {type(scripts).__name__}")

    valid = [item for item in scripts if isinstance(item, dict) and script_key(item)]
    current_ids = {script_key(item) for item in valid}

    # Persist initialization even if the filtered catalogue is currently empty.
    if not state["initialized"]:
        save_state(current_ids)
        print(f"Initialized baseline with {len(current_ids)} existing listings; no alerts sent.")
        return 0

    new_scripts = [item for item in valid if script_key(item) not in seen]
    new_scripts.reverse()

    sent = 0
    for script in new_scripts:
        payload = {
            "username": "Rscripts Launch Alerts",
            "embeds": [discord_embed(script)],
            "allowed_mentions": {"parse": []},
        }
        hook_response = requests.post(webhook, json=payload, timeout=30)
        if hook_response.status_code == 429:
            retry_after = float(hook_response.json().get("retry_after", 2))
            time.sleep(min(retry_after, 30))
            hook_response = requests.post(webhook, json=payload, timeout=30)
        hook_response.raise_for_status()
        seen.add(script_key(script))
        sent += 1

    save_state(seen)
    print(f"Checked {len(valid)} listings; sent {sent} new Discord alert(s).")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        raise
