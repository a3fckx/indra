import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { strFromU8, unzipSync } from "fflate";
import { workspace } from "../service/workspace.mjs";
import {
  examples,
  figureExamples,
  publicRun,
  sourceQuestions,
  sourceIntent,
  figureIntent,
} from "../service/figure-intent.mjs";
import { figureData, runFigure, registerFigure } from "../service/graph.mjs";
import { publicRuns } from "../service/public-runs.mjs";
import { draftPlan, workQueue } from "../src/desk/agent-work.mjs";
import { plotSpec } from "../src/desk/plot-spec.mjs";
import {
  plotBundle,
  plotName,
  notebook,
  csv,
  savedPlots,
} from "../src/desk/figure-export.mjs";

test("the Evidence agent checks registered inputs and separates catalogue records from measurements", async () => {
  const db = workspace(undefined, async (job) => {
    const info = job.prompt.split("Checked source information (evidence only): ")[1];
    assert.ok(info);
    return { text: info };
  });
  const testInputs = [
    [
      "Do you have any temperature observation data?",
      "map",
      /no individual station/,
    ],
    ["What data from ERRIE do you have?", "icon", /tas_gmean/],
    ["Do you have EERIE IFS-FESOM data?", "ifs", /Only catalogue metadata/],
    [sourceQuestions.rain, "rain", /prate/],
    [sourceQuestions.gems, "gems", /768 equal-area/],
  ];
  for (const [text, kind, pattern] of testInputs) {
    assert.equal(sourceIntent(text), kind);
    assert.ok(draftPlan(text).evidence);
    const { turn: id, threadId } = db.root.askDesk(
      { text, key: crypto.randomUUID() },
      { user: "Ada" },
    );
    await db.pump();
    const turn = db.root.turns().find((j) => j.id === id);
    assert.equal(turn.state, "COMPLETE", turn.error);
    assert.match(
      db.root
        .threads()
        .find((t) => t.id === threadId)
        .messages.at(-1).text,
      pattern,
    );
    assert.equal(turn.figure, undefined);
    assert.match(turn.evidence[0], /^[0-9a-f]{64}$/);
    if (kind === "ifs") assert.equal(turn.figureRequest.example, null);
    else assert.equal(figureIntent(turn.figureRequest.example).kind, kind);
  }
  assert.equal(sourceIntent("Which EERIE papers cite ocean data?"), undefined);
  assert.equal(savedPlots(db.root.turns()).items.length, 0);
});

test("shared figure examples expose all four starting points from one list", () => {
  assert.deepEqual(
    figureExamples.map((item) => item.kind),
    ["map", "gems", "icon", "rain"],
  );
  for (const item of figureExamples) {
    assert.equal(item.question, examples[item.kind]);
    assert.equal(figureIntent(item.question).kind, item.kind);
    assert.ok(item.label && item.topic && item.detail);
  }
  assert.equal(new Set(figureExamples.map((item) => item.question)).size, 4);
});

test("agent previews let unsupported selections reach the agent", () => {
  for (const q of new Set([...Object.values(examples), publicRun])) {
    const plan = draftPlan(q);
    assert.equal(plan.local, true);
    assert.equal(plan.steps.length, 3);
    assert.equal(
      draftPlan(q + " and draft methods and results").steps.length,
      4,
    );
  }
  assert.match(
    draftPlan("Find project sources for NextGEMS").steps[0],
    /Search/,
  );
  for (const q of [
    publicRun.replace("2023", "2020"),
    publicRun.replace("ngc3028", "ngc4008"),
    publicRun.replace("300 K", "302 K"),
    publicRun.replace("above", "below"),
    publicRun + " in India",
    publicRun + " over Greenland",
    publicRun + " with a moving average",
    publicRun + " with ERA5",
    publicRun + " June only",
    "Plot NextGEMS ngc3028 temperature trend in 2023",
    "Map ngc3028 global temperature in 2023",
  ]) {
    assert.ok(registerFigure(q).issue, q);
    assert.equal(draftPlan(q).issue, undefined);
    assert.ok(draftPlan(q).steps.length);
  }
  const missing = registerFigure("Plot ngc3028 daily temperature in Celsius");
  assert.ok(missing.issue);
  const clarified = registerFigure("2024", missing.pending);
  assert.deepEqual(clarified.plan.years, [2024]);
  assert.equal(clarified.plan.unit, "°C");
  assert.equal(
    figureIntent("Now in Celsius", registerFigure(publicRun).plan).unit,
    "°C",
  );
});

test("tasks prioritize reviews and follow-ups and only show live specialists on the active job", () => {
  const items = [
    { id: "A2" },
    { id: "G1", goal: true },
    { id: "C1", manual: true },
    { id: "I1", idea: true },
  ];
  const data = {
    paused: true,
    goals: [{ id: "G1", lastTurn: "A1", owner: "Ada", step: 2 }],
    turns: [
      { id: "A1", state: "RUNNING" },
      { id: "A2", state: "QUEUED", figureRequest: {} },
    ],
  };
  const stream = {
    id: "A1",
    stage: "Review",
    agents: ["sources", "reviewer"],
    completed: ["sources"],
  };
  const list = workQueue(items, data, stream);
  assert.deepEqual(
    list.map((t) => t.id),
    ["I1", "C1", "A2", "G1"],
  );
  assert.equal(list[2].status, "Queue paused");
  assert.equal(list[2].label, "Graph");
  assert.deepEqual(list[2].agents, []);
  assert.equal(list[3].owner, "Ada");
  assert.equal(list[3].status, "Review");
  assert.deepEqual(
    list[3].agents.map((a) => a.done),
    [true, false],
  );
  data.turns[0].state = "COMPLETE";
  assert.deepEqual(workQueue(items, data, stream).at(-1).agents, []);
});

test("Freva lists public projects and excludes personal collections before any drill-down", async () => {
  const calls = [];
  const discover = publicRuns(async (filters, options) => {
    assert.equal(options.flavour, "freva");
    calls.push(filters);
    const project = [{ value: "reanalysis", count: 10 }];
    if (!filters.project) project.push({ value: "user-someone", count: 7 });
    return {
      total: filters.project ? 10 : 17,
      facets: {
        project,
        user: [{ value: "private", count: 4 }],
        variable: [{ value: "tas", count: 5 }],
      },
    };
  });
  const index = await discover("", true);
  assert.equal(index.total, 10);
  assert.equal(index.runs.length, 1);
  await assert.rejects(
    discover("user-someone", true),
    /Unknown public project/,
  );
  const detail = await discover("reanalysis", true);
  assert.equal(detail.variables[0].value, "tas");
  assert.equal(detail.user, undefined);
  assert.deepEqual(calls, [{}, { project: "reanalysis" }]);
});

test("the public catalogue shares lookups and checks each selection against the current index", async () => {
  const calls = [];
  let t = 101;
  const facet = (value) => [{ value, count: 3 }];
  const discover = publicRuns(
    async (filters) => {
      calls.push(filters);
      return {
        total: 3,
        facets: {
          project: facet("waterpark"),
          simulation_id: facet("ngc3028"),
          variable_id: [...facet("tas"), ...facet("private path")],
        },
      };
    },
    () => t,
  );
  const [a, b] = await Promise.all([discover(), discover()]);
  assert.deepEqual(a, b);
  await assert.rejects(discover("other"), /Unknown public/);
  assert.deepEqual(calls, [{ project: "waterpark" }]);
  assert.deepEqual((await discover("ngc3028")).variables, facet("tas"));
  await discover("ngc3028");
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[1], {
    project: "waterpark",
    simulation_id: "ngc3028",
  });
  t += 900001;
  await discover();
  assert.equal(calls.length, 3);
  await assert.rejects(
    publicRuns(async () => ({
      total: 2,
      facets: { project: facet("other") },
    }))(),
    /Invalid public/,
  );
});

test("the Paper agent saves one checked daily series that feeds Plotly, Python, CSV and molab after restart", async (t) => {
  const path = mkdtempSync(join(tmpdir(), "indra-plotly-"));
  t.after(() => rmSync(path, { recursive: true, force: true }));
  const file = join(path, "state.json");
  const db = workspace(file, async () => ({ text: "RUN_FIGURE" }));
  const { turn: id } = db.root.askDesk(
    {
      text: publicRun + " and draft the methods and results section",
      key: crypto.randomUUID(),
    },
    { user: "Ada" },
  );
  assert.equal(savedPlots(db.root.turns()).items.length, 0);
  await db.pump();
  const root = workspace(file).root;
  const { turn } = savedPlots(root.turns(), id);
  assert.ok(turn, root.turns().at(-1).error);
  assert.equal(turn.figureRequest.paper, true);
  const r = turn.figure,
    rows = root.figureRows({ id });
  assert.match(r.finding, /7.682% on 2023-07-15/);
  assert.equal(rows.length, 365);
  assert.deepEqual(rows, figureData(r));
  assert.throws(() => figureData({ ...r, output: "altered" }), /differs/);
  const spec = plotSpec(r, rows, [], (key) => key, false);
  assert.equal(spec.data[1].yaxis, "y2");
  assert.deepEqual(
    spec.data[1].y,
    rows.map((row) => row[2]),
  );
  assert.deepEqual(
    spec.data[0].y,
    rows.map((row) => row[1]),
  );
  const zip = unzipSync(await plotBundle(r, rows, [])),
    name = plotName(r);
  assert.equal(strFromU8(zip[name + ".csv"]), csv(r.columns, rows));
  assert.match(strFromU8(zip[name + ".py"]), /fig.write_html/);
  assert.match(strFromU8(zip["print_figure.py"]), /fig.savefig/);
  const book = notebook(r, rows, []);
  assert.ok(
    book.includes(r.digest) &&
      book.includes("plotly.graph_objects") &&
      book.includes("2023-07-15"),
  );
});

test("leap day stays in the daily series and Celsius preserves the threshold share", async () => {
  const q = publicRun.replace("2023", "2024");
  const get = async (s) =>
    figureData((await runFigure(registerFigure(s), undefined, "")).receipt);
  const kelvin = await get(q),
    celsius = await get(q + " in °C");
  assert.equal(kelvin.length, 366);
  assert.equal(celsius[59][0], "2024-02-29");
  assert.ok(
    kelvin.every(
      (r, i) => r[1] - 273.15 === celsius[i][1] && r[2] === celsius[i][2],
    ),
  );
});

test("the ERA5 display samples each band without changing any original cells", async () => {
  const { receipt } = await runFigure(
    registerFigure(examples.map),
    undefined,
    "",
  );
  const rows = figureData(receipt);
  const { data } = plotSpec(receipt, rows, [], (x) => x, true);
  assert.equal(data[0].type, "heatmap");
  assert.equal(data[0].z.length, 127);
  assert.ok(
    data[0].z.every((b) => b.length === 360 && b.every(Number.isFinite)),
  );
  assert.deepEqual(rows, figureData(receipt));
});
