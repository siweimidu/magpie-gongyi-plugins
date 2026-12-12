// lib/sites.mjs — the two public-welfare relays, as site specs for buildRelay().
// (星驰/星驰API 已从插件移除；它的签到需要 Cloudflare 人机验证 + token 轮换，改由本地脚本 / DSH 定时任务负责。) 
//
// Login / check-in endpoints and response shapes were taken from the relays' own
// account scripts and re-verified against the live APIs. No credentials live here;
// every user signs in with their own account inside magpie.

import { httpJson, cookieFrom } from "./relay.mjs";

/** apifuli (AI福利站) — model key for chat, account email/password for daily check-in. */
export const apifuli = {
  providerId: "gongyi-apifuli",
  name: "AI福利站 (apifuli)",
  site: "https://apifuli.com",
  api: "https://apifuli.com/v1",
  keyLabel: "API Key（模型 Key）",
  models: [
    { id: "gpt-6.1-sol", name: "GPT-6.1 Sol" },
    { id: "gpt-6.2-sol", name: "GPT-6.2 Sol" },
  ],
  prompts: [
    { type: "text", key: "account", message: "apifuli 账号邮箱（可选；填了才能每日自动签到）" },
    { type: "password", key: "password", message: "apifuli 账号密码（可选；仅本地保存，用于每日签到）" },
  ],
  async doCheckin(auth) {
    const account = String(auth?.metadata?.account ?? "").trim();
    const password = String(auth?.metadata?.password ?? "");
    if (!account || !password) {
      return { outcome: "ineligible", message: "未填写 apifuli 账号邮箱/密码，无法自动签到（重新登录该 provider 时补填即可）。" };
    }
    const api = "https://apifuli.com/api/v1";
    const lg = await httpJson(api + "/auth/login", { method: "POST", body: { email: account, password } });
    const token = lg.json?.data?.access_token;
    if (!token) {
      return { outcome: "failed", message: "apifuli 登录失败：" + (lg.json?.message || lg.json?.code || ("HTTP " + lg.status)) };
    }
    const ck = await httpJson(api + "/redeem/checkin", { method: "POST", body: {}, token });
    if (ck.json?.code === 0 && ck.json?.data) {
      const d = ck.json.data;
      return {
        outcome: "claimed",
        credit: Number(d.reward) || 0,
        message: `apifuli 签到成功：奖励 +${d.reward}，连续 ${d.consecutive_days} 天，余额 ${d.balance}`,
      };
    }
    const msg = String(ck.json?.message || ck.text || "");
    if (/已经签到|已签到|已签|已领|already/i.test(msg)) {
      return { outcome: "done", message: "apifuli 今日已签到" };
    }
    return { outcome: "failed", message: "apifuli 签到失败：" + (msg || "未知") };
  },
  async doUsage(auth) {
    const acct = String(auth?.metadata?.account ?? "").trim();
    return { windows: [{ name: "apifuli 额度", display: acct || "已登录" }] };
  },
};

/** 100milionseek — the model key IS the account key; daily "claim" checks quota and redeems token-reset vouchers. */
export const milionseek = {
  providerId: "gongyi-100milionseek",
  name: "100milionseek",
  site: "https://100milionseek.top",
  api: "https://100milionseek.top/v1",
  keyLabel: "API Key（hms- 开头，同时就是模型 Key）",
  models: [
    { id: "deepseek-v4.1-flash-free", name: "DeepSeek V4.1 Flash (free)" },
    { id: "jev-1.13-free", name: "JEV 1.13 (free)" },
  ],
  prompts: [],
  async doCheckin(auth) {
    const apiKey = String(auth?.key || auth?.access || "").trim();
    if (!apiKey) {
      return { outcome: "ineligible", message: "未配置 100milionseek 模型 Key，无法核对额度。" };
    }
    const site = "https://100milionseek.top";
    const login = await fetch(site + "/api/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ api_key: apiKey }),
    });
    if (login.status !== 200) {
      return { outcome: "failed", message: "100milionseek 登录失败 HTTP " + login.status };
    }
    const cookie = cookieFrom(login);
    const me = await httpJson(site + "/api/me", { headers: cookie ? { cookie } : {} });
    if (!me.json?.today) {
      return { outcome: "failed", message: "100milionseek 读取额度失败：" + String(me.text || "").slice(0, 120) };
    }
    const used = Number(me.json.today.used) || 0;
    const rem = Number(me.json.today.remaining) || 0;
    const v = Number(me.json.token_reset_vouchers) || 0;
    if (v > 0 && used > 0) {
      const rr = await httpJson(site + "/api/vouchers/redeem", {
        method: "POST",
        body: {},
        headers: cookie ? { cookie } : {},
      });
      if (rr.json && rr.json.tokens_cleared != null) {
        return {
          outcome: "claimed",
          message: `100milionseek 已兑换：清除 ${rr.json.tokens_cleared} 用量，剩余券 ${rr.json.token_reset_vouchers}`,
        };
      }
      return { outcome: "failed", message: "100milionseek 兑换异常：" + (rr.json?.error?.code || String(rr.text || "").slice(0, 80)) };
    }
    return { outcome: "done", message: `100milionseek 额度正常：remaining=${rem} used=${used} vouchers=${v}` };
  },
  async doUsage(auth) {
    const em = String(auth?.metadata?.account ?? "").trim();
    return { windows: [{ name: "100milionseek", display: em || "已登录（Key 登录）" }] };
  },
};

export const SITES = { apifuli, milionseek };
