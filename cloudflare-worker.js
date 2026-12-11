/**
 * Cloudflare Worker Proxy for Wesda Football School Registration
 * -----------------------------------------------------------------------------
 * Why use this Worker?
 * It removes BOT_TOKEN and CHAT_ID from the public HTML file so visitors
 * cannot steal your Telegram Bot Token via View Source or DevTools.
 *
 * Setup steps on Cloudflare Dashboard (Free Plan):
 * 1. Create a Worker -> paste this code -> Deploy.
 * 2. Go to Worker Settings -> Variables and Secrets:
 *    - BOT_TOKEN      (Secret): New token from @BotFather (use /revoke on old exposed token!)
 *    - CHAT_ID        (Secret): Your Telegram Group ID (from telegram-secret.local.js)
 *    - ALLOWED_ORIGIN (Text)  : "https://your-domain.com" (comma-separated if multiple)
 *    - THREAD_ID      (Text)  : Optional topic ID (leave empty if unused)
 * 3. In professional_skills_training_registration_correct_qr.html:
 *    - Set PROXY_URL: "https://your-worker.your-subdomain.workers.dev"
 *    - Clear BOT_TOKEN: "" and CHAT_ID: "" in the HTML file.
 */

const MAX_PHOTOS = 10;
const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB per image (Telegram photo limit)

function getAllowedOrigin(request, env, url) {
  const origin = request.headers.get("Origin") || "";
  const raw = (env.ALLOWED_ORIGIN || "").trim();
  if (!raw) {
    if (env.ASSETS) {
      return origin === url.origin ? origin : "";
    }
    return origin || "*";
  }
  const allowList = raw.split(",").map((s) => s.trim()).filter(Boolean);
  return allowList.includes(origin) ? origin : "";
}

function corsHeaders(allowedOrigin) {
  const headers = {
    "Vary": "Origin",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type"
  };
  if (allowedOrigin) {
    headers["Access-Control-Allow-Origin"] = allowedOrigin;
  }
  return headers;
}

function jsonResponse(body, status, allowedOrigin) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...corsHeaders(allowedOrigin)
    }
  });
}

function sanitizeFilename(name) {
  const cleaned = String(name || "receipt.jpg")
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .replace(/^\.+/, "");
  return cleaned.slice(0, 80) || "receipt.jpg";
}

async function hasValidImageSignature(file) {
  if (!file || typeof file.slice !== "function") return false;
  const buf = await file.slice(0, 16).arrayBuffer();
  const bytes = new Uint8Array(buf);
  if (bytes.length < 4) return false;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return true; // JPEG
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return true; // PNG
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) return true; // GIF
  if (bytes[0] === 0x42 && bytes[1] === 0x4d) return true; // BMP
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) return true; // WebP
  if (
    bytes.length >= 12 &&
    bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70
  ) {
    const brand = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
    if (["heic", "heix", "hevc", "hevx", "mif1", "msf1", "avif"].includes(brand)) return true;
  }
  return false;
}

async function callTelegram(botToken, method, formData) {
  const res = await fetch(`https://api.telegram.org/bot${botToken}/${method}`, {
    method: "POST",
    body: formData
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data || !data.ok) {
    const desc = data && data.description ? data.description : `HTTP ${res.status}`;
    throw new Error(`Telegram API error: ${desc}`);
  }
  return data;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // When deployed with Cloudflare Workers Static Assets, let ASSETS serve pages/images
    if (env.ASSETS && url.pathname !== "/api/register") {
      return env.ASSETS.fetch(request);
    }

    const allowedOrigin = getAllowedOrigin(request, env, url);
    const enforceOrigin = Boolean(env.ALLOWED_ORIGIN || env.ASSETS);

    if (request.method === "OPTIONS") {
      if (enforceOrigin && !allowedOrigin) {
        return new Response("Forbidden origin", { status: 403 });
      }
      return new Response(null, { status: 204, headers: corsHeaders(allowedOrigin) });
    }

    if (request.method !== "POST") {
      return jsonResponse({ ok: false, error: "Method not allowed" }, 405, allowedOrigin);
    }

    if (enforceOrigin && !allowedOrigin) {
      return jsonResponse({ ok: false, error: "Origin not allowed" }, 403, "");
    }

    if (!env.BOT_TOKEN || !env.CHAT_ID) {
      return jsonResponse({ ok: false, error: "Server secrets not configured" }, 500, allowedOrigin);
    }

    try {
      const incoming = await request.formData();
      const fullName = String(incoming.get("fullName") || "").trim().slice(0, 120);
      const phone = String(incoming.get("phone") || "").trim().slice(0, 30);
      const submittedAt = String(incoming.get("submittedAt") || "").trim().slice(0, 60);
      const caption = String(incoming.get("caption") || "").trim().slice(0, 2000);
      const sendAsDocument = String(incoming.get("sendAsDocument") || "") === "true";
      const photos = incoming.getAll("photos");

      if (!fullName || !phone) {
        return jsonResponse({ ok: false, error: "Missing required fields" }, 400, allowedOrigin);
      }

      if (!photos.length || photos.length > MAX_PHOTOS) {
        return jsonResponse({ ok: false, error: `Attach between 1 and ${MAX_PHOTOS} images` }, 400, allowedOrigin);
      }

      for (const file of photos) {
        if (!file || typeof file.size !== "number" || file.size <= 0 || file.size > MAX_FILE_BYTES) {
          return jsonResponse({ ok: false, error: "Invalid file size (max 10 MB each)" }, 400, allowedOrigin);
        }
        if (!(await hasValidImageSignature(file))) {
          return jsonResponse({ ok: false, error: "Unsupported or invalid image file" }, 400, allowedOrigin);
        }
      }

      const chatId = String(env.CHAT_ID).trim();
      const threadId = String(env.THREAD_ID || "").trim();
      let mediaCaption = caption || `Registration: ${fullName} (${phone})`;

      if (mediaCaption.length > 1024) {
        const msgForm = new FormData();
        msgForm.append("chat_id", chatId);
        msgForm.append("text", mediaCaption);
        if (threadId) msgForm.append("message_thread_id", threadId);
        await callTelegram(env.BOT_TOKEN, "sendMessage", msgForm);
        mediaCaption = `Payment Receipt — ${fullName} (${submittedAt || phone})`;
      }

      if (photos.length === 1) {
        const singleForm = new FormData();
        singleForm.append("chat_id", chatId);
        singleForm.append("caption", mediaCaption);
        if (threadId) singleForm.append("message_thread_id", threadId);
        const safeName = sanitizeFilename(photos[0].name);
        if (sendAsDocument) {
          singleForm.append("document", photos[0], safeName);
          await callTelegram(env.BOT_TOKEN, "sendDocument", singleForm);
        } else {
          singleForm.append("photo", photos[0], safeName);
          await callTelegram(env.BOT_TOKEN, "sendPhoto", singleForm);
        }
      } else {
        const mediaForm = new FormData();
        mediaForm.append("chat_id", chatId);
        if (threadId) mediaForm.append("message_thread_id", threadId);
        const mediaType = sendAsDocument ? "document" : "photo";
        const mediaPayload = photos.map((file, index) => {
          const attachKey = `file${index}`;
          mediaForm.append(attachKey, file, sanitizeFilename(file.name));
          const item = { type: mediaType, media: `attach://${attachKey}` };
          if (index === 0) item.caption = mediaCaption;
          return item;
        });
        mediaForm.append("media", JSON.stringify(mediaPayload));
        await callTelegram(env.BOT_TOKEN, "sendMediaGroup", mediaForm);
      }

      return jsonResponse({ ok: true }, 200, allowedOrigin);
    } catch (err) {
      return jsonResponse({ ok: false, error: err && err.message ? err.message : "Failed to forward" }, 502, allowedOrigin);
    }
  }
};
