import { validProfile } from "../../src/lib/profileSchema";

interface Env {
  TCSTORE: KVNamespace;
}

const CORS_ORIGIN = "https://tc-shop.ff14.tw";
const MAX_BODY_SIZE = 100 * 1024; // 100KB
const RATE_LIMIT_MAX = 300;
const RATE_LIMIT_WINDOW = 60; // seconds

function corsHeaders(): HeadersInit {
  return {
    "Access-Control-Allow-Origin": CORS_ORIGIN,
    "Access-Control-Allow-Methods": "GET, PUT, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
  };
}

function jsonResponse(data: unknown, status: number): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      ...corsHeaders(),
    },
  });
}

async function checkRateLimit(key: string, kv: KVNamespace): Promise<boolean> {
  const raw = await kv.get(key);
  const count = raw ? parseInt(raw, 10) : 0;

  if (count >= RATE_LIMIT_MAX) {
    return false; // Rate limited
  }

  await kv.put(key, String(count + 1), { expirationTtl: RATE_LIMIT_WINDOW });
  return true;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    // CORS preflight
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders() });
    }

    // Keep the original TC counter and its current window independent of Global traffic.
    const ip = request.headers.get("CF-Connecting-IP") ?? "unknown";
    const prefix = url.pathname.startsWith("/global/") ? "global:" : "";
    const allowed = await checkRateLimit(`${prefix}ratelimit:${ip}`, env.TCSTORE);
    if (!allowed) {
      return jsonResponse({ error: "Rate limit exceeded" }, 429);
    }

    // Preserve the original TC route and keys, even for identical raw IDs.
    const match = url.pathname.match(/^\/(global\/)?profiles\/([A-Za-z0-9]{8})$/);
    if (!match) {
      return jsonResponse({ error: "Not found" }, 404);
    }

    const store = match[1] ? "global" : "tc";
    const profileId = match[2];
    const kvKey = store === "global" ? `global:profile:${profileId}` : `profile:${profileId}`;

    switch (request.method) {
      case "GET": {
        const raw = await env.TCSTORE.get(kvKey);
        if (!raw) {
          return jsonResponse({ error: "Profile not found" }, 404);
        }
        const profile: unknown = JSON.parse(raw);
        if (!validProfile(store, profile) || profile.id !== profileId) {
          return jsonResponse({ error: "Invalid stored profile" }, 500);
        }
        return jsonResponse(profile, 200);
      }

      case "PUT": {
        // Check body size
        const contentLength = request.headers.get("Content-Length");
        if (contentLength && parseInt(contentLength, 10) > MAX_BODY_SIZE) {
          return jsonResponse({ error: "Body too large" }, 413);
        }

        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return jsonResponse({ error: "Invalid JSON" }, 400);
        }

        if (!validProfile(store, body)) {
          return jsonResponse({ error: "Invalid profile data" }, 400);
        }

        // Ensure URL ID matches body ID
        if (body.id !== profileId) {
          return jsonResponse({ error: "ID mismatch" }, 400);
        }

        await env.TCSTORE.put(kvKey, JSON.stringify(body));
        return jsonResponse({ ok: true }, 200);
      }

      case "DELETE": {
        await env.TCSTORE.delete(kvKey);
        return jsonResponse({ ok: true }, 200);
      }

      default:
        return jsonResponse({ error: "Method not allowed" }, 405);
    }
  },
} satisfies ExportedHandler<Env>;
