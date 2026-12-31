// database/functions/basketplan.ts
//
// Runs in Supabase (Edge Functions, name "basketplan"), never in the browser. It brings ONE match of Basketplan (Swiss
// Basketball), the one a person asks for by its number: result, players and the official sheet (PDF). A browser cannot
// read another website by itself. It needs no key and no secret.
// It does this only: the address is fixed here and the only thing that can change is the number of the match. It does not
// go through the website, keeps nothing, and leaves out what PlayPivot does not need (e-mails and licences of the referees).
// Only the platform account may use it, until Swiss Basketball says whether it can be offered to everybody.
//
// It is copied by hand into Supabase: after changing it, it has to be deployed there again.
// Test: tests/modules/match/official-sheet.test.js

const SITE = "https://www.basketplan.ch";
const ORIGINS = ["https://playpivot.app", "https://www.playpivot.app"];
const MAX_PDF = 5000000;

const decode = (s) => s.replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
  .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const attributes = (tag) => Object.fromEntries([...tag.matchAll(/([\w]+)="([^"]*)"/g)].map((m) => [m[1], decode(m[2]).trim()]));
const number = (v) => (v === undefined || v === "" || isNaN(Number(v)) ? null : Number(v));   // empty is "nobody wrote it down", not a zero

// The two pages of a match (data and web page) turned into what the match page of PlayPivot needs
export function readGame(xml, html) {
  const tag = xml.match(/<GameOverView\b[^>]*>/), g = tag && attributes(tag[0]);
  if (!g || !g.homeTeamName || !g.guestTeamName) return null;
  // The licence is only on the web page, next to the link of each person
  const licences = {};
  for (const m of html.matchAll(/personId=(\d+)"[^>]*>(?:(?!personId=)[\s\S]){0,900}?<td[^>]*>\s*(\d{4,7})\s*</g)) licences[m[1]] = licences[m[1]] || m[2];
  const players = (rows) => [...((xml.match(new RegExp(`<${rows}>([\\s\\S]*?)</${rows}>`)) || [])[1] || "").matchAll(/<PersonGameRow\b[^>]*>/g)].map((m) => attributes(m[0])).map((p) => ({
    name: p.playerName || "", licence: licences[p.playerId] || null, number: p.playerNrThisGame || null, started: p.isStartLineup === "true",
    minutes: number(p.min), points: number(p.points), rebounds: number(p.reboundsTotal), assists: number(p.assists), fouls: number(p.individualFauls),
    made_1: number(p.freeThrowPointsSuccess), made_2: number(p.twoPointsSuccess), made_3: number(p.threePointsSuccess),
    steals: number(p.recapturedBalles), blocks: number(p.blocks), turnovers: number(p.lostBalles), evaluation: number(p.eval), plus_minus: number(p.divergence),
  }));
  return {
    number: ((xml.match(/\b\d\d-\d{5}\b/) || [])[0]) || null, date: (g.gameDate || "").slice(0, 10) || null, competition: g.leagueName || null, location: g.locationLabel || g.locationName || null,
    referees: [g.referee_1Name, g.referee_2Name, g.referee_3Name].filter(Boolean),
    sides: [{ name: g.homeTeamName, score: number(g.homeResult), players: players("homeTeamRows") }, { name: g.guestTeamName, score: number(g.guestResult), players: players("guestTeamRows") }],
  };
}

export async function handle(req, env, call = fetch) {
  const origin = req.headers.get("origin") || "";
  const headers = {
    "Content-Type": "application/json", "Vary": "Origin", "Access-Control-Allow-Origin": ORIGINS.includes(origin) ? origin : ORIGINS[0],
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS",
  };
  const answer = (status, body) => new Response(JSON.stringify(body), { status, headers });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (req.method !== "POST") return answer(405, { error: "method" });

  // Who asks: the database answers, with the session of the person
  const session = req.headers.get("authorization") || "", apikey = req.headers.get("apikey") || "";
  if (!session || !apikey) return answer(401, { error: "not_allowed" });
  try {
    const who = await call(`${env.SUPABASE_URL}/rest/v1/rpc/is_platform_controller`, { method: "POST", headers: { Authorization: session, apikey, "Content-Type": "application/json" }, body: "{}" });
    if (!who.ok || (await who.json()) !== true) return answer(403, { error: "not_allowed" });
  } catch { return answer(502, { error: "failed" }); }

  let body = null;
  try { body = await req.json(); } catch { /* not JSON: refused below */ }
  const id = body && String(body.game || "");
  if (!/^\d{1,9}$/.test(id || "")) return answer(400, { error: "game" });

  const get = (path) => call(SITE + path, { signal: AbortSignal.timeout(20000), redirect: "error" });
  try {
    const [data, page] = await Promise.all([get(`/showGameOverview.do?gameId=${id}&xmlView=true`), get(`/showGameOverview.do?gameId=${id}`)]);
    if (!data.ok || !page.ok) return answer(502, { error: "site" });
    const html = await page.text(), game = readGame(await data.text(), html);
    if (!game) return answer(404, { error: "not_found" });
    // The official sheet, when there is one. Without it the match is still useful.
    const path = (html.match(/\/basketplan_static\/scoresheets\/[\w\-./%]+\.pdf/) || [])[0];
    let pdf = null;
    if (path && !path.includes("..")) {
      try {
        const file = await get(path), bytes = file.ok ? new Uint8Array(await file.arrayBuffer()) : null;
        if (bytes && bytes.length <= MAX_PDF) { let s = ""; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768)); pdf = btoa(s); }
      } catch { /* the data of the web are still sent; the page says that the sheet is missing */ }
    }
    return answer(200, { game, pdf });
  } catch (e) { console.error("basketplan:", e && e.name); return answer(502, { error: "site" }); }
}

if (typeof Deno !== "undefined") Deno.serve((req) => handle(req, Deno.env.toObject()));
