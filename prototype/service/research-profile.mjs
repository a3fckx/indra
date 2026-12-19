// One instance per Indra project. The user always comes from the authenticated
// request. Only reviewed summaries survive a restart. Grants stay in memory.
import { createHash, randomBytes, randomUUID } from "node:crypto";
import {
  existsSync,
  readFileSync,
  renameSync,
  writeFileSync,
  mkdirSync,
} from "node:fs";
import { dirname } from "node:path";
import { hash } from "./science.mjs";
import { examples } from "./figure-intent.mjs";

const api = "https://gems.dkrz.de/api/freva-nextgen";
const realm = "https://keycloak.dkrz.de/realms/freva";
const verify = realm + "/device";
const userinfo = realm + "/protocol/openid-connect/userinfo";
const fields = ["rain", "icon", "map", "gems"];
const safe = (v, n) =>
  typeof v === "string"
    ? v
        .replace(/[\p{Cc}\p{Cf}]/gu, " ")
        .trim()
        .slice(0, n)
    : "";
const required = (ok, message) => {
  if (!ok) throw Error(message);
};
const identify = (text) => {
  if (/\b(?:ngc3028|nextgems)\b/i.test(text)) return "gems";
  if (/\b(precipitation|prate|rainfall|rain|pr)\b/i.test(text)) return "rain";
  if (/\b(icon|eerie|tas_gmean|ssp245)\b/i.test(text)) return "icon";
  if (/\b(temperature|era5|reanalysis|tas|t2m)\b/i.test(text)) return "map";
};
export function preferences({ focus = "auto", purpose = "plot" }) {
  required(
    ["auto", ...fields].includes(focus) && ["plot", "paper"].includes(purpose),
    "Choose a listed topic and output.",
  );
  return { focus, purpose };
}

// Only fixed local questions can be proposed. Imported titles, filenames and
// account identifiers never turn into prompts or open a project chat.
export function seed(
  user,
  saved = {},
  profile = {},
  turns = [],
  archived = [],
) {
  const { focus, purpose } = preferences(saved);
  const last =
    profile.recall === false
      ? undefined
      : turns.findLast(
          (t) =>
            t.state === "COMPLETE" &&
            t.requestedBy === user &&
            !t.automatic &&
            !t.goalId &&
            !archived.includes(t.threadId) &&
            fields.includes(t.figure?.plan?.kind),
        );
  const sources = [
    [focus === "auto" ? null : focus, "Your selected interest"],
    [last?.figure.plan.kind, "Your last figure in this project"],
    [identify((profile.datasets || []).join(" ")), "Your pinned datasets"],
    [
      identify(
        [
          ...(saved.gems?.catalog?.models || []),
          ...(saved.gems?.catalog?.variables || []),
        ].join(" "),
      ),
      "Your GEMS catalogue",
    ],
    [
      identify((saved.orcid?.works || []).map((w) => w.title).join(" ")),
      "Your selected ORCID record",
    ],
  ];
  const [kind, reason] = sources.find(([k]) => fields.includes(k)) || [
    "rain",
    "Example from the Indra library",
  ];
  const name = safe(
    profile.displayName || saved.gems?.name || user.split("@")[0],
    60,
  );
  const plan =
    focus === "auto" && last?.figure.plan.kind === kind
      ? last.figure.plan
      : null;
  let question = examples[kind];
  if (plan?.years?.every(Number.isInteger)) {
    const [a, b, c, d] = plan.years;
    if (kind === "rain" && plan.years.length === 4)
      question =
        "Plot zonal mean precipitation for " +
        a +
        "–" +
        b +
        " and " +
        c +
        "–" +
        d;
    if (kind === "icon" && plan.years.length === 1)
      question = "Plot global ICON temperature in " + a;
    if (kind === "gems")
      question =
        examples.gems.replace("2023", String(a)) +
        (plan.unit === "°C" ? " in Celsius" : "");
    else if (plan.unit === "K") question += " in kelvin";
  }
  return {
    name,
    focus,
    purpose,
    kind,
    reason,
    question,
    paper: question + " and draft the methods and results section",
    source: {
      rain: "NCEP/NCAR Reanalysis 1",
      icon: "EERIE ICON · SSP2-4.5",
      map: "Copernicus ERA5",
      gems: "NextGEMS · ngc3028",
    }[kind],
    linked: !!saved.gems,
    recent: last
      ? { chat: last.threadId, id: last.id, title: last.figure.title }
      : null,
    paperCount: saved.orcid?.works.length || 0,
  };
}

async function json(request, url, options = {}, limit = 131072) {
  try {
    const r = await request(url, {
      ...options,
      signal: AbortSignal.timeout(12000),
      redirect: "error",
    });
    let size = 0;
    const parts = [];
    for await (const part of r.body) {
      size += part.length;
      if (size > limit) throw Error();
      parts.push(part);
    }
    return {
      ok: r.ok,
      status: r.status,
      body: JSON.parse(Buffer.concat(parts).toString("utf8")),
    };
  } catch {
    throw Error("The research service did not respond as expected. Try again.");
  }
}
const post = (request, path, params) =>
  json(request, api + "/auth/v2/" + path, {
    method: "POST",
    body: new URLSearchParams(params),
  });

async function catalogue(request, username, auth) {
  if (!/^[\w.-]{1,64}$/.test(username)) return null;
  try {
    const uri =
      api +
      "/databrowser/metadata-search/user/uri?" +
      new URLSearchParams({ user: username });
    const { ok, body } = await json(request, uri, { headers: auth }, 1048576);
    if (!ok || !Number.isSafeInteger(body.total_count) || body.total_count < 0)
      return null;
    if (body.total_count === 0)
      return { count: 0, models: [], variables: [], projects: [] };
    const f = body.facets;
    // A server that ignored the user filter must never seed a personal profile.
    if (
      !Array.isArray(f?.user) ||
      f.user.length !== 2 ||
      f.user[0] !== username ||
      Number(f.user[1]) !== body.total_count
    )
      return null;
    function labels(a) {
      if (!Array.isArray(a)) return [];
      return a
        .filter(
          (v, i) =>
            i % 2 === 0 &&
            Number(a[i + 1]) > 0 &&
            typeof v === "string" &&
            /^[\w. -]{1,60}$/.test(v),
        )
        .slice(0, 5);
    }
    return {
      count: body.total_count,
      models: labels(f.model),
      variables: labels(f.variable),
      projects: labels(f.project),
    };
  } catch {
    return null;
  }
}
async function summarize(request, access, includeCatalog, clock) {
  const headers = {
    authorization: "Bearer " + access,
    accept: "application/json",
  };
  const { ok, body } = await json(request, userinfo, { headers });
  required(
    ok && typeof body?.sub === "string" && body.sub.length > 0,
    "DKRZ could not verify this account. Reconnect to GEMS.",
  );
  const username = safe(body.preferred_username, 80);
  return {
    subject: hash([realm, body.sub]),
    name: safe(body.name, 60) || username || "GEMS researcher",
    username,
    includeCatalog,
    catalog: includeCatalog
      ? await catalogue(request, username, headers)
      : null,
    checked: clock(),
  };
}

export function orcidId(value) {
  const id = safe(value, 120)
    .replace(/^https:\/\/orcid.org\//i, "")
    .replace(/\/$/, "")
    .toUpperCase();
  required(
    /^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/.test(id),
    "Enter an ORCID iD or https://orcid.org/ URL.",
  );
  const check = [...id.replaceAll("-", "").slice(0, 15)].reduce(
    (v, c) => (v + Number(c)) * 2,
    0,
  );
  const digit = (12 - (check % 11)) % 11;
  required(
    id.at(-1) === (digit === 10 ? "X" : String(digit)),
    "Check the last digit of the ORCID iD.",
  );
  return id;
}
async function publications(request, value) {
  const id = orcidId(value);
  const { ok, body } = await json(
    request,
    "https://pub.orcid.org/v3.0/" + id + "/works",
    { headers: { accept: "application/json" } },
    8000000,
  );
  required(
    ok && Array.isArray(body?.group),
    "Could not read public works from ORCID. Check the iD or try later.",
  );
  const works = body.group
    .map((group) => {
      const summary = group?.["work-summary"]?.[0];
      const title = safe(summary?.title?.title?.value, 220);
      const year = safe(summary?.["publication-date"]?.year?.value, 4);
      return { title, year: /^\d{4}$/.test(year) ? year : "" };
    })
    .filter((w) => w.title)
    .sort((a, b) => b.year.localeCompare(a.year))
    .slice(0, 3);
  return { id, works };
}

export function researchProfiles(file, request = fetch, clock = Date.now) {
  let saved =
    file && existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
  const attempts = new Map(),
    grants = new Map(),
    previews = new Map();
  function remove(map, k) {
    clearTimeout(map.get(k)?.timer);
    map.delete(k);
  }
  function keep(map, k, entry) {
    remove(map, k);
    map.set(k, entry);
    entry.timer = setTimeout(
      () => {
        if (map.get(k) === entry) map.delete(k);
      },
      Math.max(1, entry.until - clock()),
    ).unref();
    return entry;
  }
  function persist(k, patch) {
    const next = { ...saved, [k]: { ...saved[k], ...patch } };
    if (file) {
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file + ".tmp", JSON.stringify(next), { mode: 0o600 });
      renameSync(file + ".tmp", file);
    }
    saved = next;
  }
  function status(user) {
    const k = hash(user),
      p = saved[k] || {},
      g = grants.get(k);
    const { subject, ...gems } = p.gems || {};
    const preview = previews.get(k);
    return {
      ...preferences(p),
      orcid: p.orcid || null,
      pendingWorks:
        preview?.data && preview.until > clock()
          ? { id: preview.id, record: preview.data }
          : null,
      worksError:
        preview?.error && preview.until > clock() ? preview.error : null,
      gems: subject
        ? { ...gems, activeUntil: g?.until > clock() ? g.until : null }
        : null,
    };
  }
  function checked(map, k, id, allowed) {
    const task = map.get(k);
    required(
      allowed() && task && task.id === id && task.until > clock(),
      "This request expired or was cancelled. Start again.",
    );
    return task;
  }
  async function update(user, input, allowed = () => true) {
    required(!!user && allowed(), "Project access ended.");
    const k = hash(user);
    const { action, id } = input || {};
    if (action === "preferences") persist(k, preferences(input));
    else if (action === "disconnect" || action === "cancel") {
      remove(attempts, k);
      if (action === "disconnect") {
        remove(grants, k);
        persist(k, { gems: null });
      }
    } else if (action === "connect") {
      const prior = attempts.get(k);
      required(
        !prior || clock() - prior.start >= 5000,
        "Wait a few seconds before reconnecting.",
      );
      const task = keep(attempts, k, {
        user,
        id: randomUUID(),
        start: clock(),
        until: clock() + 600000,
        includeCatalog: input.includeCatalog === true,
        verifier: randomBytes(32).toString("base64url"),
      });
      const { ok, body } = await post(request, "device", {
        scope: "openid profile",
        code_challenge_method: "S256",
        code_challenge: createHash("sha256")
          .update(task.verifier)
          .digest("base64url"),
      });
      checked(attempts, k, task.id, allowed);
      required(
        ok &&
          body?.verification_uri === verify &&
          typeof body.device_code === "string" &&
          body.device_code &&
          typeof body.user_code === "string" &&
          /^[A-Za-z0-9-]{4,24}$/.test(body.user_code) &&
          Number.isSafeInteger(body.expires_in) &&
          body.expires_in > 0,
        "GEMS sign-in is currently unavailable.",
      );
      task.until = Math.min(task.until, task.start + body.expires_in * 1000);
      task.interval =
        Math.max(5, Number.isSafeInteger(body.interval) ? body.interval : 5) *
        1000;
      task.next = clock() + task.interval;
      task.device = body.device_code;
      return {
        id: task.id,
        code: body.user_code,
        url: verify,
        until: task.until,
        wait: task.interval,
      };
    } else if (action === "poll") {
      const task = checked(attempts, k, id, allowed);
      required(
        task.device && !task.busy,
        "GEMS is already checking this request.",
      );
      if (clock() < task.next) return { id, wait: task.next - clock() };
      task.busy = true;
      try {
        const { ok, body } = await post(request, "token", {
          grant_type: "urn:ietf:params:oauth:grant-type:device_code",
          device_code: task.device,
          "device-code": task.device,
          code_verifier: task.verifier,
        });
        checked(attempts, k, id, allowed);
        const why = String(
          body?.error || body?.detail?.error || body?.detail,
        ).match(/\b(authorization_pending|slow_down)\b/)?.[1];
        if (!ok && ["authorization_pending", "slow_down"].includes(why)) {
          if (why === "slow_down") task.interval += 5000;
          task.next = clock() + task.interval;
          return { id, wait: task.interval };
        }
        required(
          ok &&
            typeof body?.access_token === "string" &&
            body.access_token &&
            (!body.token_type || /^bearer$/i.test(body.token_type)),
          "GEMS sign-in was declined or expired. Start again to reconnect.",
        );
        const ttl = body.expires_in;
        const exp = body.expires ?? body.exp ?? body.expires_at;
        const until = Math.min(
          clock() + 3600000,
          Number.isFinite(ttl) ? clock() + ttl * 1000 : Infinity,
          Number.isFinite(exp) ? exp * 1000 : Infinity,
        );
        required(
          (Number.isFinite(ttl) || Number.isFinite(exp)) && until > clock(),
          "DKRZ access has no valid lifetime. Reconnect first.",
        );
        const summary = await summarize(
          request,
          body.access_token,
          task.includeCatalog,
          clock,
        );
        checked(attempts, k, id, allowed);
        required(until > clock(), "GEMS access expired. Start again.");
        const { subject, ...review } = summary;
        keep(attempts, k, {
          user,
          id,
          summary,
          access: body.access_token,
          until: Math.min(until, clock() + 300000),
          grantUntil: until,
          start: task.start,
        });
        return { id, review };
      } catch (e) {
        if (attempts.get(k) === task) remove(attempts, k);
        throw e;
      } finally {
        task.busy = false;
      }
    } else if (action === "confirm") {
      const task = checked(attempts, k, id, allowed);
      required(task.summary, "Finish signing in to GEMS first.");
      persist(k, { gems: task.summary });
      keep(grants, k, {
        user,
        id: randomUUID(),
        access: task.access,
        until: task.grantUntil,
      });
      remove(attempts, k);
    } else if (action === "refresh") {
      const grant = checked(grants, k, grants.get(k)?.id, allowed);
      const summary = await summarize(
        request,
        grant.access,
        saved[k].gems.includeCatalog,
        clock,
      );
      checked(grants, k, grant.id, allowed);
      required(
        summary.subject === saved[k]?.gems?.subject,
        "GEMS account changed. Reconnect first.",
      );
      persist(k, { gems: summary });
    } else if (action === "works") {
      const preview = keep(previews, k, {
        user,
        id: randomUUID(),
        until: clock() + 300000,
      });
      try {
        preview.data = await publications(request, input.orcid);
      } catch (error) {
        preview.error = error.message;
        throw error;
      }
      checked(previews, k, preview.id, allowed);
      return { id: preview.id, record: preview.data };
    } else if (action === "saveWorks") {
      const preview = checked(previews, k, id, allowed);
      required(preview.data, "Review the works first.");
      persist(k, { orcid: preview.data });
      remove(previews, k);
    } else if (action === "removeWorks" || action === "discardWorks") {
      remove(previews, k);
      if (action === "removeWorks") persist(k, { orcid: null });
    } else throw Error("Unknown profile action.");
    return { profile: status(user) };
  }
  return {
    update,
    status,
    forget(user) {
      for (const map of [grants, attempts, previews]) remove(map, hash(user));
    },
    revokeMissing(allowed) {
      for (const map of [grants, attempts, previews]) {
        for (const [k, entry] of map) if (!allowed(entry.user)) remove(map, k);
      }
    },
    async initialize(user, choices) {
      const k = hash(user);
      if (saved[k]) return;
      persist(k, preferences(choices));
      // A public lookup failure must never prevent someone joining Indra.
      if (choices.orcid)
        await update(user, { action: "works", orcid: choices.orcid }).catch(
          () => {},
        );
    },
    seed(user, ...args) {
      const k = hash(user),
        preview = previews.get(k);
      return {
        ...seed(user, saved[k], ...args),
        reviewWorks: !!(
          preview &&
          preview.until > clock() &&
          (preview.data || preview.error)
        ),
      };
    },
  };
}
