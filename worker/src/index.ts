import { validProfile } from "../../src/lib/profileSchema";
import { manageAccount, membership, sharedItems } from "./accounts";

const CORS_ORIGIN = "https://tc-shop.ff14.tw";
const MAX_BODY_SIZE = 100 * 1024; // 100KB
const TC_RATE_LIMIT_MAX = 300;
const TC_RATE_LIMIT_WINDOW = 60; // seconds

function corsHeaders(account = false): HeadersInit {
  return {
    "Access-Control-Allow-Origin": CORS_ORIGIN,
    "Access-Control-Allow-Methods": account ? "POST, OPTIONS" : "GET, PUT, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
  };
}

function jsonResponse(data: unknown, status: number, account = false): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      ...corsHeaders(account),
      ...(account && { "Cache-Control": "no-store" }),
    },
  });
}

async function accountRequest(request: Request, kv: KVNamespace, id?: string) {
  try {
    if (id) {
      if (request.method !== "GET") return jsonResponse({ error: "Method not allowed" }, 405);
      const response = jsonResponse(await sharedItems(kv, id), 200);
      response.headers.set("Cache-Control", "no-store");
      return response;
    }
    if (request.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405, true);
    if (request.headers.get("Content-Type")?.split(";")[0] !== "application/json") {
      return jsonResponse({ error: "Expected JSON" }, 415, true);
    }
    const reader = request.body?.getReader();
    if (!reader) return jsonResponse({ error: "Missing request" }, 400, true);
    const decoder = new TextDecoder();
    let bytes = 0;
    let raw = "";
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 2048) {
        await reader.cancel();
        return jsonResponse({ error: "Body too large" }, 413, true);
      }
      raw += decoder.decode(value, { stream: true });
    }
    let input: unknown;
    try {
      input = JSON.parse(raw + decoder.decode());
    } catch {
      return jsonResponse({ error: "Invalid JSON" }, 400, true);
    }
    const result = await manageAccount(kv, input);
    return jsonResponse(result.body, result.status, true);
  } catch {
    return jsonResponse({ error: "Account service unavailable" }, 503, !id);
  }
}

async function checkTcRateLimit(ip: string, kv: KVNamespace): Promise<boolean> {
  const key = `ratelimit:${ip}`;
  const raw = await kv.get(key);
  const count = raw ? parseInt(raw, 10) : 0;

  if (count >= TC_RATE_LIMIT_MAX) {
    return false; // Rate limited
  }

  await kv.put(key, String(count + 1), { expirationTtl: TC_RATE_LIMIT_WINDOW });
  return true;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const account = url.pathname === "/global/accounts";
    const shared = url.pathname.match(/^\/global\/shared\/([A-Za-z0-9]{8})$/);

    // CORS preflight
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(account) });
    }

    // Keep the TC counter and expiry unchanged during the Global rollout.
    const ip = request.headers.get("CF-Connecting-IP") ?? "unknown";
    let allowed: boolean;
    if (url.pathname.startsWith("/global/")) {
      const scope = account ? "accounts" : shared ? "shared" : "profiles";
      const prefix = scope === "profiles" ? "global:" : `global:${scope}:`;
      try {
        const result = await env.GLOBAL_LIMITER.limit({ key: `${prefix}ratelimit:${ip}` });
        allowed = result.success;
      } catch {
        // Avoid sending polling traffic back to KV during a limiter outage.
        console.error(JSON.stringify({ event: "global_rate_limit", scope, outcome: "unavailable" }));
        return jsonResponse({ error: "Rate limiter unavailable" }, 503, account);
      }
      if (!allowed) {
        console.warn(JSON.stringify({ event: "global_rate_limit", scope, outcome: "denied" }));
      }
    } else {
      allowed = await checkTcRateLimit(ip, env.TCSTORE);
    }
    if (!allowed) {
      return jsonResponse({ error: "Rate limit exceeded" }, 429, account);
    }
    if (account || shared) return accountRequest(request, env.TCSTORE, shared?.[1]);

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
        if (store === "global" && await membership(env.TCSTORE, profileId)) {
          return jsonResponse({ error: "Unlink this character first" }, 409);
        }
        await env.TCSTORE.delete(kvKey);
        return jsonResponse({ ok: true }, 200);
      }

      default:
        return jsonResponse({ error: "Method not allowed" }, 405);
    }
  },
} satisfies ExportedHandler<Env>;
