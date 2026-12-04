const crypto = require("crypto");

const DB_URL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const DB_TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const KEY = "phone-calc-data";

function same(a, b) {
  const x = Buffer.from(String(a || ""));
  const y = Buffer.from(String(b || ""));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

async function redis(cmd) {
  const r = await fetch(DB_URL, {
    method: "POST",
    headers: { Authorization: "Bearer " + DB_TOKEN },
    body: JSON.stringify(cmd)
  });
  if (!r.ok) throw new Error("database answered " + r.status);
  const out = await r.json();
  return out.result;
}

module.exports = async function handler(req, res) {
  try {
    res.setHeader("Cache-Control", "no-store");
    const pass = process.env.APP_PASSWORD;
    if (!pass || !DB_URL || !DB_TOKEN) {
      return res.status(500).json({
        error: "not configured",
        hasPassword: !!pass,
        hasDbUrl: !!DB_URL,
        hasDbToken: !!DB_TOKEN
      });
    }
    if (!same(req.headers["x-password"], pass)) {
      return res.status(401).json({ error: "wrong password" });
    }
    if (req.method === "GET") {
      const v = await redis(["GET", KEY]);
      return res.status(200).json({ data: v ? JSON.parse(v) : null });
    }
    if (req.method === "POST") {
      let body = req.body;
      if (typeof body === "string") body = JSON.parse(body);
      const s = JSON.stringify((body && body.data) || null);
      if (s.length > 500000) return res.status(413).json({ error: "too big" });
      await redis(["SET", KEY, s]);
      return res.status(200).json({ ok: true });
    }
    return res.status(405).json({ error: "method" });
  } catch (e) {
    return res.status(500).json({ error: "server", detail: String((e && e.message) || e) });
  }
};

