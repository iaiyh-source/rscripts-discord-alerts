const API_URL = "https://api.rscripts.net/v1/scripts";
const STATE_KEY = "seen_ids";
const LIMIT = 48;
const MAX_SEEN = 5000;

function scriptKey(script) {
  return String(script?.id || script?.slug || "").trim();
}

function scriptUrl(script) {
  const slug = String(script?.slug || "").trim();
  return slug ? `https://rscripts.net/script/${encodeURIComponent(slug)}` : "https://rscripts.net/scripts";
}

function makeEmbed(script) {
  const game = script?.game || {};
  const creator = script?.creator || {};
  const title = String(script?.title || "New Rscripts listing").slice(0, 256);
  const fields = [
    { name: "Creator", value: String(creator?.username || "Unknown").slice(0, 1024), inline: true },
    { name: "Game", value: String(game?.title || "Unknown").slice(0, 1024), inline: true },
    { name: "Verified creator", value: creator?.isVerified ? "Yes" : "No", inline: true },
    { name: "Key system", value: "No", inline: true },
  ];
  const embed = {
    title,
    url: scriptUrl(script),
    description: String(script?.description || "A new script was published on Rscripts.").slice(0, 4000),
    color: 0x5865F2,
    fields,
    footer: { text: "Rscripts • New verified, keyless listing" },
  };
  if (script?.createdAt) {
    const date = new Date(script.createdAt);
    if (!Number.isNaN(date.getTime())) embed.timestamp = date.toISOString();
  }
  const image = script?.imageUrl || game?.thumbnailUrl;
  if (typeof image === "string" && image.startsWith("https://")) {
    embed.thumbnail = { url: image };
  }
  return embed;
}

async function sendDiscord(webhook, script) {
  const response = await fetch(webhook, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      username: "Rscripts Launch Alerts",
      embeds: [makeEmbed(script)],
      allowed_mentions: { parse: [] },
    }),
  });
  if (response.status === 429) {
    const retry = await response.json().catch(() => ({}));
    const waitMs = Math.min(Number(retry.retry_after || 2) * 1000, 30000);
    await new Promise(resolve => setTimeout(resolve, waitMs));
    const retryResponse = await fetch(webhook, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        username: "Rscripts Launch Alerts",
        embeds: [makeEmbed(script)],
        allowed_mentions: { parse: [] },
      }),
    });
    if (!retryResponse.ok) throw new Error(`Discord webhook failed: ${retryResponse.status} ${await retryResponse.text()}`);
    return;
  }
  if (!response.ok) throw new Error(`Discord webhook failed: ${response.status} ${await response.text()}`);
}

export default {
  async scheduled(controller, env, ctx) {
    if (!env.RSCRIPTS_API_KEY || !env.DISCORD_WEBHOOK_URL || !env.RSCRIPTS_STATE) {
      throw new Error("Missing RSCRIPTS_API_KEY, DISCORD_WEBHOOK_URL, or RSCRIPTS_STATE binding.");
    }

    const response = await fetch(API_URL + "?" + new URLSearchParams({
      sort: "newest",
      noKeySystem: "true",
      verifiedOnly: "true",
      limit: String(LIMIT),
      page: "1",
    }), {
      headers: {
        Authorization: `Bearer ${env.RSCRIPTS_API_KEY}`,
        Accept: "application/json",
      },
    });
    if (!response.ok) throw new Error(`Rscripts API failed: ${response.status} ${await response.text()}`);

    const body = await response.json();
    if (!body || body.success !== true || !Array.isArray(body.data)) {
      throw new Error("Unexpected Rscripts API response format.");
    }

    const scripts = body.data.filter(item => item && typeof item === "object" && scriptKey(item));
    const currentIds = scripts.map(scriptKey);
    const stored = await env.RSCRIPTS_STATE.get(STATE_KEY, "json");

    // First execution records a baseline and deliberately sends no old alerts.
    if (!stored || stored.initialized !== true) {
      await env.RSCRIPTS_STATE.put(STATE_KEY, JSON.stringify({
        initialized: true,
        ids: currentIds.slice(0, MAX_SEEN),
        updatedAt: new Date().toISOString(),
      }));
      console.log(`Baseline initialized with ${currentIds.length} listings; no alerts sent.`);
      return;
    }

    const seen = new Set((stored.ids || []).map(String));
    const unseen = scripts.filter(script => !seen.has(scriptKey(script))).reverse();

    for (const script of unseen) {
      await sendDiscord(env.DISCORD_WEBHOOK_URL, script);
      seen.add(scriptKey(script));
      // Save after each successful alert so retries do not repost already-sent items.
      await env.RSCRIPTS_STATE.put(STATE_KEY, JSON.stringify({
        initialized: true,
        ids: Array.from(seen).slice(-MAX_SEEN),
        updatedAt: new Date().toISOString(),
      }));
    }
    console.log(`Checked ${scripts.length} listings; sent ${unseen.length} new alert(s).`);
  },
};
