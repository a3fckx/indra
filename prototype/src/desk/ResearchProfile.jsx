import React, { useState, useEffect, useRef } from "react";
import { figureExamples } from "../../service/figure-intent.mjs";
import { scoped } from "../scope.mjs";
import "./research-profile.css";

const topics = {
  auto: "Use my research history",
  ...Object.fromEntries(figureExamples.map((item) => [item.kind, item.topic])),
};
async function profileRequest(input, signal) {
  const r = await fetch(scoped("/research-profile"), {
    signal,
    ...(input
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(input),
        }
      : {}),
  });
  const out = await r.json();
  if (!r.ok) throw Error(out.error || "Could not load this research profile.");
  return out;
}

export function LocalData({ choose }) {
  const [sample, set] = useState(null),
    [error, fail] = useState("");
  const serial = useRef(0);
  async function select(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    const turn = ++serial.current;
    set(null);
    fail("");
    if (!file) return;
    try {
      const { inspectCsv } = await import("./local-csv.mjs");
      const data = await inspectCsv(file);
      if (serial.current === turn) set(data);
    } catch (err) {
      if (serial.current === turn) fail(err.message);
    }
  }
  return (
    <details className="dk-local-data">
      <summary>Inspect a CSV on this device</summary>
      <p>
        Choose one CSV up to 2 MB. Indra reads the first 20,000 rows in this
        tab. No file contents or paths are sent to the host.
      </p>
      <input
        type="file"
        aria-label="Choose a local CSV"
        accept=".csv,text/csv"
        onChange={select}
      />
      {error && <p role="alert">{error}</p>}
      {sample && (
        <>
          <p>
            {sample.rows.toLocaleString()} rows inspected ·{" "}
            {sample.columns.length
              ? "Showing up to six numeric columns"
              : "No numeric columns found"}
          </p>
          {sample.columns.map((column, i) => (
            <div className="dk-seed-stat" key={i}>
              <strong>{column.label}</strong>
              <small>
                {column.min} to {column.max} · {column.missing} missing
              </small>
            </div>
          ))}
          {choose && sample.topic && (
            <button
              type="button"
              className="dk-link"
              onClick={() => choose(sample.topic)}
            >
              Select interest · {topics[sample.topic]}
            </button>
          )}
          <button type="button" className="dk-link" onClick={() => set(null)}>
            Clear preview
          </button>
        </>
      )}
    </details>
  );
}

function GemsRecord({ value }) {
  const c = value.catalog;
  return (
    <div className="dk-seed-summary">
      <strong>{value.name}</strong>
      {value.username && <small>DKRZ · {value.username}</small>}
      {value.includeCatalog &&
        (c ? (
          <>
            <p>{c.count.toLocaleString()} user catalogue entries</p>
            {Object.entries({
              Projects: c.projects,
              Models: c.models,
              Variables: c.variables,
            }).map(([k, v]) =>
              v.length ? (
                <small key={k}>
                  {k} · {v.join(", ")}
                </small>
              ) : null,
            )}
          </>
        ) : (
          <small>
            Personal catalogue unavailable. Only identity was verified.
          </small>
        ))}
      <small>Checked {new Date(value.checked).toLocaleString()}</small>
    </div>
  );
}
function Works({ record }) {
  return (
    <div className="dk-seed-summary">
      <a
        href={"https://orcid.org/" + record.id}
        target="_blank"
        rel="noreferrer"
      >
        {record.id} ↗
      </a>
      <small>Public record · Ownership unverified</small>
      {record.works.length ? (
        record.works.map(({ title, year }, i) => (
          <p key={i}>
            {year && year + " · "}
            {title}
          </p>
        ))
      ) : (
        <p>No public works found.</p>
      )}
    </div>
  );
}

export function ResearchProfile({ ctx, data, show }) {
  const seed = data.scope.seed;
  const [profile, load] = useState(null),
    [busy, lock] = useState(false),
    [error, fail] = useState("");
  const [focus, choose] = useState(seed.focus),
    [purpose, select] = useState(seed.purpose);
  const [link, setLink] = useState(null),
    [catalog, include] = useState(false);
  const [orcid, write] = useState(""),
    [works, review] = useState(null);
  const [saved, notice] = useState("");
  const revision = useRef(0);
  useEffect(() => {
    const controller = new AbortController();
    profileRequest(null, controller.signal)
      .then((p) => {
        if (!controller.signal.aborted) {
          load(p);
          review(p.pendingWorks);
          if (p.worksError) fail(p.worksError);
        }
      })
      .catch((e) => {
        if (!controller.signal.aborted) fail(e.message);
      });
    return () => {
      revision.current++;
      controller.abort();
    };
  }, []);
  async function run(input, done) {
    if (busy) return;
    const id = ++revision.current;
    lock(true);
    fail("");
    notice("");
    try {
      const result = await profileRequest(input);
      if (revision.current !== id) return;
      if (result.profile) {
        load(result.profile);
        await ctx.act(async () => {});
      }
      done?.(result);
    } catch (e) {
      if (revision.current === id) fail(e.message);
    } finally {
      if (revision.current === id) lock(false);
    }
  }
  useEffect(() => {
    if (!link?.code || busy) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const out = await profileRequest(
          { action: "poll", id: link.id },
          controller.signal,
        );
        if (!controller.signal.aborted)
          setLink(out.review ? out : { ...link, wait: out.wait });
      } catch (e) {
        if (!controller.signal.aborted) {
          setLink(null);
          fail(e.message);
        }
      }
    }, link.wait);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [link, busy]);
  const g = profile?.gems;
  useEffect(() => {
    if (!g?.activeUntil) return;
    const expiry = setTimeout(
      () =>
        load((p) =>
          p?.gems === g ? { ...p, gems: { ...g, activeUntil: null } } : p,
        ),
      Math.max(0, g.activeUntil - Date.now()),
    );
    return () => clearTimeout(expiry);
  }, [g]);
  const active = g?.activeUntil > Date.now();
  const gemsState = link
    ? link.review
      ? "review"
      : "waiting"
    : g
      ? active
        ? "connected"
        : "saved"
      : "off";
  return (
    <div className="dk-research-profile">
      <small>
        {data.scope.user} · Personal to this project. The host can read saved
        profile data; suggested questions enter chat only when you send them.
      </small>
      {error && (
        <p role="alert" className="dk-error">
          {error}
        </p>
      )}
      {saved && <small role="status">{saved}</small>}
      <section>
        <h3>First question</h3>
        <label>
          Research interest
          <select value={focus} onChange={(e) => choose(e.target.value)}>
            {Object.entries(topics).map(([id, name]) => (
              <option value={id} key={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Preferred output
          <select value={purpose} onChange={(e) => select(e.target.value)}>
            <option value="plot">Figure</option>
            <option value="paper">Figure and paper draft</option>
          </select>
        </label>
        <small>
          Automatic suggestions use your most recent figure, pinned datasets,
          GEMS catalogue and selected papers, in that order.
        </small>
        <button
          type="button"
          className="dk-new"
          disabled={busy || !profile}
          onClick={() =>
            run({ action: "preferences", focus, purpose }, () =>
              notice("Saved for your next chat."),
            )
          }
        >
          Save starting point
        </button>
      </section>
      <section className="dk-profile-gems">
        <div className="dk-profile-head">
          <h3>GEMS · DKRZ</h3>
          <span className="dk-profile-status" data-state={gemsState}>
            {gemsState === "connected"
              ? "Connected"
              : gemsState === "saved"
                ? "Saved snapshot"
                : gemsState === "review"
                  ? "Review import"
                  : gemsState === "waiting"
                    ? "Waiting for approval"
                    : "Not connected"}
          </span>
        </div>
        {link ? (
          link.review ? (
            <>
              <p>Is this the GEMS account you want to use for this project?</p>
              <GemsRecord value={link.review} />
              <div className="dk-line dk-profile-actions">
                <button
                  type="button"
                  className="dk-new"
                  disabled={busy}
                  onClick={() =>
                    run({ action: "confirm", id: link.id }, () => {
                      setLink(null);
                      notice("GEMS profile connected.");
                    })
                  }
                >
                  Save this GEMS profile
                </button>
                <button
                  type="button"
                  className="dk-link"
                  disabled={busy}
                  onClick={() =>
                    run({ action: "cancel", id: link.id }, () => setLink(null))
                  }
                >
                  Cancel
                </button>
              </div>
            </>
          ) : (
            <>
              <p>
                Open DKRZ sign-in and enter this code for the connection you
                started here.
              </p>
              <code className="dk-device-code">{link.code}</code>
              <a href={link.url} target="_blank" rel="noreferrer">
                Continue at keycloak.dkrz.de ↗
              </a>
              <small role="status">
                Waiting for approval until{" "}
                {new Date(link.until).toLocaleTimeString()}. Keep this panel
                open.
              </small>
              <div className="dk-line dk-profile-actions">
                <button
                  type="button"
                  className="dk-link"
                  disabled={busy}
                  onClick={() =>
                    run({ action: "cancel", id: link.id }, () => setLink(null))
                  }
                >
                  Cancel connection
                </button>
              </div>
            </>
          )
        ) : g ? (
          <>
            <GemsRecord value={g} />
            {active ? (
              <small>
                Profile access until{" "}
                {new Date(g.activeUntil).toLocaleTimeString()}.
              </small>
            ) : (
              <small>Saved snapshot. Reconnect to refresh it.</small>
            )}
            <div className="dk-line dk-profile-actions">
              {active ? (
                <button
                  type="button"
                  className="dk-link"
                  disabled={busy}
                  onClick={() =>
                    run({ action: "refresh" }, () =>
                      notice("GEMS profile refreshed."),
                    )
                  }
                >
                  Refresh
                </button>
              ) : (
                <button
                  type="button"
                  className="dk-new"
                  disabled={busy || !profile}
                  onClick={() =>
                    run({ action: "connect", includeCatalog: catalog }, setLink)
                  }
                >
                  Reconnect GEMS
                </button>
              )}
              <button
                type="button"
                className="dk-link"
                disabled={busy}
                onClick={() =>
                  run({ action: "disconnect" }, () =>
                    notice("GEMS connection and imported profile removed."),
                  )
                }
              >
                Disconnect and clear
              </button>
            </div>
          </>
        ) : (
          <>
            <p>
              Sign in at DKRZ to verify your name and username. Indra never
              sees your password.
            </p>
            <label className="dk-seed-check">
              <input
                type="checkbox"
                checked={catalog}
                onChange={(e) => include(e.target.checked)}
              />
              <span>
                Include a summary of my GEMS catalogue (counts, projects,
                models and variables)
              </span>
            </label>
            <small>
              Without it, Indra saves only your name and username. No files,
              desktop or ClimateClaw conversations are read. Temporary access
              stays on the server and ends within an hour or when you
              disconnect.
            </small>
            <div className="dk-line dk-profile-actions">
              <button
                type="button"
                className="dk-new"
                disabled={busy || !profile}
                onClick={() =>
                  run({ action: "connect", includeCatalog: catalog }, setLink)
                }
              >
                Connect GEMS
              </button>
            </div>
          </>
        )}
      </section>
      <section>
        <h3>Public research · ORCID</h3>
        {profile?.orcid && !works && (
          <>
            <Works record={profile.orcid} />
            <button
              type="button"
              className="dk-link"
              disabled={busy}
              onClick={() =>
                run({ action: "removeWorks" }, () => {
                  write("");
                  notice("Saved papers removed.");
                })
              }
            >
              Remove papers
            </button>
          </>
        )}
        {works ? (
          <>
            <Works record={works.record} />
            {works.record.works.length > 0 && (
              <button
                type="button"
                className="dk-link"
                disabled={busy}
                onClick={() =>
                  run({ action: "saveWorks", id: works.id }, () => {
                    review(null);
                    write("");
                    notice("Saved selected record.");
                  })
                }
              >
                Use these papers
              </button>
            )}
            <button
              type="button"
              className="dk-link"
              disabled={busy}
              onClick={() =>
                run({ action: "discardWorks" }, () => review(null))
              }
            >
              Discard preview
            </button>
          </>
        ) : (
          <>
            <label>
              ORCID iD
              <input
                value={orcid}
                onChange={(e) => write(e.target.value)}
                maxLength={100}
                placeholder="0000-0000-0000-000X"
              />
            </label>
            <small>
              Indra sends this iD to ORCID and previews up to three recent
              public works. Confirm the record before saving.
            </small>
            <button
              type="button"
              className="dk-link"
              disabled={busy || !profile || !orcid.trim()}
              onClick={() => run({ action: "works", orcid }, review)}
            >
              Preview papers
            </button>
          </>
        )}
      </section>
      <LocalData
        choose={(v) => {
          choose(v);
          notice("Interest selected. Save your starting point to apply it.");
        }}
      />
      <button
        type="button"
        className="dk-link"
        onClick={() => show({ kind: "profile" })}
      >
        Writing and chat preferences
      </button>
    </div>
  );
}
