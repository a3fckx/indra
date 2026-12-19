import assert from "node:assert/strict";
import test from "node:test";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { unzipSync, strFromU8 } from "fflate";
import { workspace } from "../service/workspace.mjs";
import {
  confirmationIntent,
  examples,
  figureIntent,
  portals,
} from "../service/figure-intent.mjs";
import { registerFigure, runFigure, figureData } from "../service/figures.mjs";
import { datasets, cloudDocs } from "../service/eerie.mjs";
import {
  csv,
  notebook,
  paperText,
  plotName,
  plotPython,
  plotBundle,
  savedPlots,
} from "../src/desk/figure-export.mjs";

const rain =
  "Make a zonal mean plot of precipitation for the average between 1961 and 1990 as well as 1991 and 2020";
const icon =
  "using the ICON simulations, give me the global temperature plot for the year 2023";

test("data selection requires compatible fields, dates, and geometry", () => {
  for (const q of [
    "plot ICON precipitation 1961 1990 1991 2020",
    "plot ICON temperature map 2023",
    "plot ICON sea surface temperature in 2023",
    "plot temperature map for Brazil in 2023",
    "plot TRMM precipitation for 1961–1990 and 1991–2020",
    "plot precipitation time series for 1961–1990 and 1991–2020",
    "plot ERA5 temperature map 2023 in °F",
    "plot ERA5 zonal precipitation 1961 1990 1991 2020",
    "plot ICON temperature in 2015",
    "plot CMIP7 temperature map 2023",
    "plot global ICON temperature in July 2023",
    "plot ICON temperature in 2023-03",
    "plot zonal precipitation 1961 1991 1991 2020",
    "plot zonal precipitation for 1960 1990 1991 2020",
    "plot ICON temperature for 2024 and 2025",
    "plot seasonal precipitation 1961 1990 1991 2020",
  ])
    assert.ok(registerFigure(q)?.issue, q);
  for (const q of [
    "Show R2 as a plot",
    "Why did the ICON temperature plot fail?",
    "/discover icon",
    "hello",
  ])
    assert.equal(figureIntent(q), undefined);
});

test("one figure engine registers NextGEMS with frozen protocol revisions", async () => {
  const rainRequest = registerFigure(examples.rain);
  assert.equal(
    rainRequest.plan.revision,
    "d252d6fa386a15d677ee4a4f423533559e0177449bf204e541df1178d51b55a1",
  );
  const request = registerFigure(examples.gems);
  assert.equal(request.plan.protocol, "indra.nextgems/1");
  assert.equal(
    request.plan.revision,
    "c2356f9d0f4b68fd4525f55d09c3eda5035b666eebff6ecd3a983eed0fc5ab2d",
  );
  const { receipt } = await runFigure(request, undefined, "");
  const rows = figureData(receipt);
  assert.equal(rows.length, 365);
  assert.equal(rows[0][0], "2023-01-01");
  assert.equal(receipt.output.length, 64);
});

test("the registered rows replay, include exact units and fail on drift", async () => {
  for (const [key, n] of Object.entries({ rain: 94, icon: 12, map: 12288 })) {
    const request = registerFigure(examples[key]);
    const { receipt } = await runFigure(request, undefined, "");
    const rows = figureData(receipt);
    assert.equal(rows.length, n);
    assert.equal(receipt.kernel, null);
    assert.equal(csv(receipt.columns, rows).trim().split("\n").length, n + 1);
    assert.ok(paperText(receipt).includes(receipt.output));
    assert.ok(notebook(receipt, rows, []).includes(receipt.digest));
    assert.throws(
      () => figureData({ ...receipt, output: "changed" }),
      /differs/,
    );
    await assert.rejects(
      runFigure({ ...request, plan: { ...request.plan, unit: "other" } }),
      /changed/,
    );
    if (key === "map") {
      assert.equal(new Set(rows.map(([lat]) => lat)).size, 127);
      assert.ok(Math.abs(receipt.globalMean - 14.982777565149556) < 1e-10);
    } else {
      assert.ok(rows.every(([, a, b, d]) => b - a === d));
      if (key === "rain") {
        assert.ok(
          rows.every(
            ([lat, a, b], i) =>
              a >= 0 && b >= 0 && (!i || rows[i - 1][0] < lat),
          ),
        );
        assert.match(receipt.coverage, /720 months/);
        assert.ok(rows.some((r) => r[3] > 0) && rows.some((r) => r[3] < 0));
      }
    }
  }
});

test("an accepted EERIE offer renders the 2026 figure instead of a chat-only promise", async () => {
  const requests = [];
  const reply = [
    "Can't produce an India graph from what's here — the inventory has no India regional subset.",
    "Two honest options: if you're after global context, I can render the EERIE `tas_gmean` monthly line for 2026 (r2 and r3, which differ by −0.0016 K on average per [1]); if you need actual India, the data has to come from outside.",
    "[[resume: India 2026 timeline / India 2026 climate timeline | no India subset in inventory; global EERIE line offered | Should I render the global EERIE r2/r3 2026 line for context?]]",
  ].join("\n");
  const db = workspace(undefined, async (job) => {
    requests.push(job);
    return {
      text: requests.length === 1 ? reply : job.tools?.RUN_FIGURE ? "RUN_FIGURE" : "A plain chat answer.",
      session: "offer-session",
      version: "fixture",
    };
  });
  const act = (name, args) =>
    db.root[name](
      { ...args, key: crypto.randomUUID() },
      { user: "Researcher" },
    );
  const first = act("askDesk", { text: "show in india graph dude" });
  await db.pump();
  const offered = db.root.turns().find((t) => t.id === first.turn);
  assert.equal(offered.state, "COMPLETE", offered.error);
  assert.equal(
    offered.card.question,
    "Should I render the global EERIE r2/r3 2026 line for context?",
  );
  assert.equal(requests.length, 1);

  act("askDesk", { id: first.threadId, text: "do that" });
  await db.pump();
  const last = db.root.turns().at(-1);
  assert.equal(last.state, "COMPLETE", last.error);
  assert.equal(requests.length, 2);
  assert.equal(last.selectedTool, "RUN_FIGURE");
  assert.equal(last.figure.plan.kind, "icon");
  assert.deepEqual(last.figure.plan.years, [2026]);
  assert.equal(last.figure.plan.unit, "°C");
  assert.equal(db.root.figureRows({ id: last.id }).length, 12);
  assert.match(
    db.root
      .threads()
      .find((t) => t.id === first.threadId)
      .messages.at(-1).text,
    /2026/,
  );

  // A bare confirmation without a supported figure offer stays a chat reply.
  const other = act("askDesk", { text: "Explain this project." });
  await db.pump();
  act("askDesk", { id: other.threadId, text: "do that" });
  await db.pump();
  assert.equal(requests.length, 4);
  assert.equal(db.root.turns().at(-1).figure, undefined);

  // Alternatives, single members and negatives must not become a plot.
  const asked = "Should I render the global EERIE r2/r3 2026 line for context?";
  assert.equal(confirmationIntent("no", asked), undefined);
  assert.equal(
    confirmationIntent("do that", "Should I render ERA5 or EERIE 2026?"),
    undefined,
  );
  assert.equal(
    confirmationIntent(
      "do that",
      "Should I render just r2 for 2026 from EERIE?",
    ),
    undefined,
  );
  assert.equal(confirmationIntent("yes", asked).years[0], 2026);
  assert.equal(confirmationIntent("do that.", asked).kind, "icon");
  assert.equal(confirmationIntent(asked, asked).kind, "icon");
  assert.equal(
    confirmationIntent(
      "do that",
      "If you just want one global 2026 line as context, the EERIE series is fine and I'd render it (either member, or both to show the -0.0016 K spread).",
    ).years[0],
    2026,
  );
  assert.equal(
    confirmationIntent(
      "yes",
      "Render from the inventory: NCEP/NCAR zonal precipitation, the 2023 ERA5 annual temperature map, and NextGEMS ngc3028 daily global temperature for 2023.",
    ),
    undefined,
  );
  assert.equal(
    confirmationIntent(
      "yes",
      "Use global EERIE tas_gmean as 2026 stand-in, or seek a regional India dataset?",
    ),
    undefined,
  );
});

test("agent-selected figures preserve same-thread edits, clarification and manuscript", async () => {
  const db = workspace(undefined, async (job) => {
    assert.ok(job.figureProposal);
    return { text: job.figureProposal.plan ? "RUN_FIGURE" : "Which year?" };
  });
  async function ask(text, id) {
    const ref = db.root.askDesk(
      { text, id, key: crypto.randomUUID() },
      { user: "Researcher" },
    );
    await db.pump();
    const turn = db.root.turns().find((t) => t.id === ref.turn);
    assert.equal(turn.state, "COMPLETE", turn.error);
    return turn;
  }
  const a = await ask(icon);
  assert.equal(a.figure.plan.kind, "icon");
  assert.equal(
    figureIntent("Plot ICON SSP2-4.5 temperature in 2023").kind,
    "icon",
  );
  assert.equal(figureIntent("Now in K", a.figure.plan).unit, "K");
  const b = await ask("Now in kelvin", a.threadId);
  assert.equal(b.figure.plan.unit, "K");
  const first = (t) => db.root.figureRows({ id: t.id })[0][1];
  assert.ok(Math.abs(first(b) - first(a) - 273.15) < 1e-12);
  const c = await ask("What about 2024?", a.threadId);
  assert.deepEqual(c.figure.plan.years, [2024]);
  const d = await ask(rain);
  assert.equal(d.figure.plan.kind, "rain");
  const e = await ask("Draft the methods and results section", d.threadId);
  assert.equal(e.figure.output, d.figure.output);
  assert.match(
    db.root
      .threads()
      .find((t) => t.id === d.threadId)
      .messages.at(-1).text,
    /## Methods/,
  );
  const f = await ask("Plot global ICON temperature");
  assert.equal(f.figure, undefined);
  assert.equal((await ask("2023", f.threadId)).figure.output, a.figure.output);
  const g = await ask("Plot zonal precipitation for 1971–1980 and 2001–2010");
  assert.match(g.figure.coverage, /240 months/);
  assert.notEqual(g.figure.output, d.figure.output);
  assert.throws(() => db.root.figureRows({ id: f.id }), /completed figure/);
});

test("availability remains distinct from loaded data", () => {
  assert.equal(portals.length, 6);
  assert.equal(datasets("ERRIE IFS-FESOM").items[0].loaded, false);
  const { cmip7 } = datasets("CMIP7 ACCESS-ESM1-6 historical");
  assert.equal(cmip7.total, 1);
  assert.ok(
    cloudDocs("CMIP7 ACCESS-ESM1-6 historical")[0].quote.includes(
      "Metadata only",
    ),
  );
});

test(
  "configured Shunya checks all plotted differences",
  { skip: !process.env.INDRA_SHUNYA_ROOT },
  async () => {
    for (const q of [rain, icon, examples.map]) {
      const { receipt } = await runFigure(registerFigure(q));
      assert.equal(receipt.kernel.matches, figureData(receipt).length);
    }
  },
);

test("Run once completes one local figure, and replies can target an earlier figure", async () => {
  const db = workspace(undefined, async (job) => {
    assert.ok(job.figureProposal);
    return { text: job.figureProposal.plan ? "RUN_FIGURE" : "Which year?" };
  });
  const act = (name, args) =>
    db.root[name](
      { ...args, key: crypto.randomUUID() },
      { user: "Researcher" },
    );
  const goal = act("startGoal", { text: rain, cadence: "once" });
  await db.pump();
  await db.pump();
  assert.equal(goal.status, "Complete");
  const first = db.root.turns().at(-1);
  assert.equal(first.figure.plan.kind, "rain");
  assert.equal(first.step, 1);
  assert.equal(goal.next, null);
  act("askDesk", { id: goal.threadId, text: icon });
  await db.pump();
  assert.equal(db.root.turns().at(-1).figure.plan.kind, "icon");
  act("askDesk", {
    id: goal.threadId,
    resume: first.id,
    text: "Draft the methods and results section",
  });
  await db.pump();
  const last = db.root.turns().at(-1);
  assert.equal(last.figure.output, first.figure.output);
  assert.equal(last.figureRequest.paper, true);
  assert.equal(db.root.turns().length, 3);
});

test("Notebook saves the verified plot rows once, and can open replies by their own ID", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "indra-plots-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, "project.json");
  const db = workspace(path, async () => ({ text: "RUN_FIGURE" }));
  async function ask(text, id) {
    const { turn } = db.root.askDesk(
      { text, id, key: crypto.randomUUID() },
      { user: "Researcher" },
    );
    await db.pump();
    const item = db.root.turns().find((t) => t.id === turn);
    assert.equal(item.state, "COMPLETE", item.error);
    return item;
  }
  const a = await ask(icon);
  const b = await ask("Now in kelvin", a.threadId);
  const c = await ask("Draft the methods and results section", a.threadId);
  const rows = db.root.figureRows({ id: b.id });
  const disk = JSON.parse(readFileSync(path));
  assert.equal(Object.keys(disk.notebookPlots).length, 2);
  const restarted = workspace(path);
  const turns = restarted.root.turns();
  assert.deepEqual(restarted.root.figureRows({ id: c.id }), rows);
  assert.deepEqual(
    savedPlots(turns).items.map((t) => t.id),
    [c.id, a.id],
  );
  assert.equal(savedPlots(turns, b.id).turn.id, b.id);
  assert.equal(savedPlots(turns, "unknown").turn, undefined);
  assert.equal(savedPlots([{ ...a, state: "FAILED" }]).items.length, 0);
  assert.throws(
    () => workspace().root.figureRows({ id: c.id }),
    /completed figure/,
  );
  disk.notebookPlots[b.figure.output] = disk.notebookPlots[a.figure.output];
  writeFileSync(path, JSON.stringify(disk));
  assert.throws(
    () => workspace(path).root.figureRows({ id: c.id }),
    /does not match/,
  );
  delete disk.notebookPlots;
  writeFileSync(path, JSON.stringify(disk));
  assert.deepEqual(workspace(path).root.figureRows({ id: c.id }), rows);
});

test("Data exports the visible Python and exactly the plotted inputs", async () => {
  const coast = JSON.parse(
    readFileSync(new URL("../src/desk/coast.json", import.meta.url)),
  );
  for (const kind of ["rain", "icon", "map"]) {
    const { receipt: r } = await runFigure(
      registerFigure(examples[kind]),
      undefined,
      "",
    );
    const name = plotName(r),
      rows = figureData(r);
    const code = plotPython(r);
    assert.match(code, /import plotly\.graph_objects as go/);
    assert.match(code, /fig\.write_html/);
    assert.ok(code.includes(name + ".csv"));
    assert.ok(!/marimo|@app\.cell|mo\.ui|json\.loads\("\{/.test(code));
    const files = unzipSync(await plotBundle(r, rows, coast));
    assert.equal(strFromU8(files[name + ".py"]), code);
    assert.equal(strFromU8(files[name + ".csv"]), csv(r.columns, rows));
    assert.equal(JSON.parse(strFromU8(files["run.json"])).output, r.output);
    assert.equal(Boolean(files["coast.json"]), kind === "map");
    if (kind === "map")
      assert.deepEqual(JSON.parse(strFromU8(files["coast.json"])), coast);
    const edited = code.replace("show_detail = True", "show_detail = False");
    const custom = unzipSync(await plotBundle(r, rows, coast, edited));
    assert.equal(strFromU8(custom[name + ".py"]), edited);
    assert.equal(plotPython(r), code);
  }
});

test("a follow-up period resolves against the prior rainfall figure and regional offers stay unaccepted", async () => {
  const prior = registerFigure(examples.rain).plan;
  for (const q of ["from 1990 to 1995", "1990 to 1995 global"]) {
    const spec = figureIntent(q, prior);
    assert.equal(spec.kind, "rain");
    assert.deepEqual(spec.years, [1961, 1989, 1990, 1995]);
  }
  assert.ok(figureIntent("for 1190", prior).issue);
  // Repeating a period in the comparison clause must not double-count years.
  assert.deepEqual(
    figureIntent(
      "Plot the global zonal mean of NCEP/NCAR Reanalysis 1 precipitation for 1961–1989 and 1990–1995, with the 1990–1995 minus 1961–1989 difference",
      prior,
    ).years,
    [1961, 1989, 1990, 1995],
  );
  // A regional offer cannot be confirmed into the global figure.
  const offered =
    "The closest supported run is the India regional zonal mean from NCEP/NCAR Reanalysis 1 prate over 68–97°E, 8–37°N.\n" +
    "Exact plot request: “Plot NCEP/NCAR Reanalysis 1 precipitation zonal mean over India for 1961–1989 and 1990–1995.”";
  assert.equal(confirmationIntent("do that", offered), undefined);
  const global =
    "Exact plot request: “Plot the global zonal mean of NCEP/NCAR Reanalysis 1 precipitation for 1961–1989 and 1990–1995, with the 1990–1995 minus 1961–1989 difference.”";
  assert.deepEqual(
    confirmationIntent("do that", global).years,
    [1961, 1989, 1990, 1995],
  );
  const { receipt } = await runFigure(
    registerFigure("from 1990 to 1995", prior),
    undefined,
    "",
  );
  assert.deepEqual(receipt.labels, ["1961–1989", "1990–1995"]);
});
