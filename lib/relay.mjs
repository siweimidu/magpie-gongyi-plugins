// lib/relay.mjs — shared builder for a "public-welfare relay" provider plugin.
//
// Each site is an OpenAI-compatible API (verified: GET /v1/models returns 200 with
// the model key as Bearer). Model use needs only the model key; daily check-in needs
// the site account (email/password, or a refresh token, or — for 100milionseek — the
// model key itself).
//
// Multi-account: authorize() returns a stable `accountId` derived from the key, so
// magpie stores each distinct key as its own account (`provider#accountId`) — you can
// add as many accounts as you have keys, and magpie's built-in daily plugin check-in
// runs checkin() once per account.
//
//   config()        -> declares the provider (npm @ai-sdk/openai-compatible, api base, models)
//   auth.methods    -> one "api" method: a model-key prompt + optional extra fields
//   auth.loader     -> { baseURL, apiKey }
//   auth.checkin    -> per-account daily check-in / quota
//   provider.models -> the model list

import { createHash } from "node:crypto";

/** POST/GET JSON that always parses a JSON body, even on 4xx (these relays answer errors as JSON). */
export async function httpJson(url, { method = "GET", body, token, headers = {} } = {}) {
  const h = { ...headers };
  if (body !== undefined) h["content-type"] = "application/json";
  if (token) h.authorization = "Bearer " + token;
  const res = await fetch(url, {
    method,
    headers: h,
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: typeof AbortSignal !== "undefined" && AbortSignal.timeout ? AbortSignal.timeout(8000) : undefined,
  });
  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* not JSON */ }
  return { status: res.status, json, text, res };
}

/** Collect Set-Cookie pairs into a single Cookie header value. */
export function cookieFrom(res) {
  try {
    const list = typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [];
    return list.map((c) => String(c).split(";")[0]).filter(Boolean).join("; ");
  } catch {
    return "";
  }
}

/** Read the model key from whatever field name the host / prompt may use. */
export function pickKey(inputs) {
  for (const name of ["key", "apiKey", "token", "secret", "api_key"]) {
    const v = inputs?.[name];
    if (typeof v === "string" && v.trim()) return v.trim();
  }
  return "";
}

/** Stable per-key account id: re-login the same key replaces, a different key adds a new account. */
export function accountIdFor(key) {
  return "gongyi:" + createHash("sha256").update(String(key ?? "")).digest("hex").slice(0, 16);
}

/**
 * Build one magpie/opencode 1.x provider plugin from a site spec.
 * spec = { providerId, name, site, website?, api, keyLabel?, models:[{id,name}], prompts?:[], doCheckin(auth) }
 */
export function buildRelay(spec, input, options = {}) {
  const PROVIDER = spec.providerId;
  const modelMap = () =>
    Object.fromEntries((spec.models || []).map((m) => [m.id, { name: m.name || m.id }]));

  // Method prompts: always a model-key field first, then the site's extra fields
  // (account / password / refresh_token). Extra fields land in auth.metadata.
  const prompts = [
    { type: "password", key: "key", message: spec.keyPrompt || "模型 Key（该账号的 API Key）" },
    ...(spec.prompts || []),
  ];

  const method = {
    type: "api",
    label: spec.keyLabel || "API Key（模型 Key）",
    prompts,
    async authorize(inputs = {}) {
      const key = pickKey(inputs);
      if (!key) return { type: "failed", error: "请填写模型 Key" };
      const metadata = {};
      for (const p of spec.prompts || []) metadata[p.key] = String(inputs?.[p.key] ?? "");
      const accountId =
        typeof spec.accountIdFor === "function"
          ? spec.accountIdFor({ key, metadata })
          : accountIdFor(key);
      return { type: "success", key, accountId, metadata };
    },
  };

  return {
    config: async (cfg) => {
      cfg.provider = cfg.provider || {};
      if (!cfg.provider[PROVIDER]) {
        cfg.provider[PROVIDER] = {
          name: spec.name,
          npm: "@ai-sdk/openai-compatible",
          api: spec.api,
          models: modelMap(),
          // These relays have no balance/probe endpoint; without this magpie keeps
          // probing and the account rows show endless loading bars.
          noBalanceProbe: spec.noBalanceProbe !== false,
        };
      }
    },

    auth: {
      provider: PROVIDER,
      website: spec.website || spec.site,
      methods: [method],

      async loader(getAuth, provider) {
        let auth = {};
        try { auth = (await getAuth()) || {}; } catch { /* no saved auth yet */ }
        const baseURL =
          (provider && (provider.api || (provider.options && provider.options.baseURL))) ||
          spec.api;
        const apiKey = auth.key || auth.access || "";
        return { baseURL, apiKey };
      },

      async checkin(getAuth) {
        let auth = {};
        try { auth = (await getAuth()) || {}; } catch { /* ignore */ }
        try {
          return await spec.doCheckin(auth);
        } catch (e) {
          return {
            outcome: "failed",
            message: spec.name + " 签到异常：" + (e && e.message ? e.message : String(e)),
          };
        }
      },

      // 额度窗口：驱动 magpie 账号行的额度/用量条（不实现的话该条一直是骨架，看起来像"加载不出来"）。
      async usage(getAuth) {
        let auth = {};
        try { auth = (await getAuth()) || {}; } catch { /* ignore */ }
        try {
          const u = await spec.doUsage(auth);
          if (u && Array.isArray(u.windows) && u.windows.length) return u;
        } catch (e) {
          /* fall through to text window */
        }
        const label = (auth && auth.metadata && auth.metadata.account) || "已登录";
        return { windows: [{ name: spec.usageName || "额度", display: String(label) }] };
      },
    },

    provider: {
      id: PROVIDER,
      models: () => modelMap(),
    },
  };
}
