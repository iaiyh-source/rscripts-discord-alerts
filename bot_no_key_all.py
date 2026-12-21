#!/usr/bin/env python3
"""Poll Rscripts for new keyless scripts from verified or unverified creators."""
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
STATE_FILE = Path("seen_no_key_all.json")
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


def save_state(seen: set[str]) -> None:
    payload = {
        "initialized": True,
        "ids": sorted(seen)[-MAX_SEEN:],
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }
    STATE_FILE.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")


def script_key(script: dict) -> str:
    return str(script.get("id") or script.get("slug") or "").strip()


def script_url(script: dict) -> str:
    slug = str(script.get("slug") or "").strip()
    return f"https://rscripts.net/script/{quote(slug, safe='')}" if slug else "https://rscripts.net/scripts"


def discord_embed(script: dict) -> dict:
    game = script.get("game") or {}
    creator = script.get("creator") or {}
    risk = script.get("risk") or {}
    title = str(script.get("title") or "New Rscripts listing")[:256]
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
            pass
    embed = {
        "title": title,
        "url": script_url(script),
        "description": str(script.get("description") or "A new keyless script was published on Rscripts.")[:4000],
        "color": 0x2ECC71,
        "fields": fields,
        "footer": {"text": "Rscripts • New keyless listing (verified + unverified creators)"},
    }
    if timestamp:
        embed["timestamp"] = timestamp
    image = script.get("imageUrl") or game.get("thumbnailUrl")
    if image and str(image).startswith("https://"):
        embed["thumbnail"] = {"url": str(image)}
    if risk.get("level"):
        fields.append({"name": "Rscripts risk screening", "value": str(risk.get("level"))[:1024], "inline": True})
    return embed


def main() -> int:
    api_key = required_env("RSCRIPTS_API_KEY")
    webhook = required_env("DISCORD_WEBHOOK_URL_ALL")
    state = load_state()
    seen = set(state["ids"])

    response = requests.get(
        API_URL,
        headers={"Authorization": f"Bearer {api_key}", "Accept": "application/json"},
        params={"sort": "newest", "noKeySystem": "true", "limit": LIMIT, "page": 1},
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
    if not state["initialized"]:
        save_state(current_ids)
        print(f"Initialized second alert baseline with {len(current_ids)} existing keyless listings; no old alerts sent.")
        return 0

    new_scripts = [item for item in valid if script_key(item) not in seen]
    new_scripts.reverse()
    sent = 0
    for script in new_scripts:
        payload = {
            "username": "Rscripts Keyless Alerts",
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
    print(f"Checked {len(valid)} keyless listings; sent {sent} new Discord alert(s).")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        raise
