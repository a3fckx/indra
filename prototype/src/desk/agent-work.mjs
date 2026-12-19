import { taskRank } from "./tasks.mjs";

export function graphSteps(plan, paper) {
  const [a, b, c, d] = plan.years;
  const work = {
    rain: [
      "Check NCEP/NCAR coverage for " + a + "–" + b + " and " + c + "–" + d,
      "Compare day-weighted rainfall by latitude in mm/day",
    ],
    icon: [
      "Align the two ICON simulations for " + a,
      "Compare 12 monthly means and check r3 minus r2",
    ],
    map: [
      "Check 12 ERA5 temperature fields for " + a,
      "Weight by days and map 12,288 cells in " + plan.unit,
    ],
    gems: [
      "Check daily ngc3028 coverage for " + a,
      "Compare global temperature and area above 300 K",
    ],
  }[plan.kind];
  return [
    ...work,
    "Save the plot in Notebook and prepare Python in Data",
    ...(paper ? ["Draft methods, results and limitations in chat"] : []),
  ];
}

// State and specialist completions come from the workspace and its event stream.
// Do not mark a proposed or partially streamed answer complete.
export function workQueue(tasks, data, stream) {
  return [...tasks]
    .sort((a, b) => taskRank(a) - taskRank(b))
    .map((item) => {
      const goal = item.goal && data.goals.find((g) => g.id === item.id);
      const job = data.turns.find(
        (t) => t.id === (goal ? goal.lastTurn : item.id),
      );
      const live =
        job?.state === "RUNNING" && stream?.id === job.id ? stream : null;
      const agents = (live?.agents || []).map((id) => ({
        id,
        done: live.completed?.includes(id),
      }));
      const status =
        data.paused && job?.state === "QUEUED"
          ? "Queue paused"
          : job?.state === "QUEUED"
            ? "Queued"
            : live?.stage || item.status;
      return {
        ...item,
        status,
        agents,
        job,
        owner: goal?.owner,
        label: job?.figureRequest?.inventory
          ? "Evidence"
          : job?.figureRequest
            ? "Graph"
            : goal
              ? "Goal · step " + goal.step
              : item.manual
                ? "Follow-up"
                : item.idea || item.run
                  ? "Review"
                  : "Indra",
      };
    });
}
