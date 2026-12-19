export function chatTitle(t, data) {
  const turn = data.turns?.find(
    (j) => j.threadId === t.id && (j.briefDate || j.topic),
  );
  if (turn?.briefDate) return "Daily brief · " + turn.briefDate;
  if (turn?.topic && !t.branchOf) return turn.topic;
  if (t.question.startsWith("/discover"))
    return data.studies?.find((s) => s.threadId === t.id)?.title || t.question;
  if (t.id === data.homeThread)
    return (
      t.messages.find((m) => m.actor === "Researcher")?.text ||
      "Earlier conversation"
    );
  return t.question;
}
export const activeState = (state) =>
  ["RUNNING", "QUEUED", "NEEDS_APPROVAL"].includes(state);
export function taskBucket(item) {
  if (item.idea || item.manual || item.status === "Review plan") return "needs";
  if (item.goal && ["Watching", "Scheduled"].includes(item.status))
    return "following";
  return "running";
}
export function taskRank(item) {
  if (item.idea || item.status === "Review plan") return 0;
  if (item.manual) return 1;
  return taskBucket(item) === "following" ? 3 : 2;
}
export function taskGroups(items) {
  return [
    {
      key: "needs",
      label: "Needs you",
      hint: "Decisions and follow-ups",
      items: items.filter((i) => taskBucket(i) === "needs"),
    },
    {
      key: "running",
      label: "In progress",
      hint: "Work Indra is doing now",
      items: items.filter((i) => taskBucket(i) === "running"),
    },
    {
      key: "following",
      label: "Following",
      hint: "Goals and project watches",
      items: items.filter((i) => taskBucket(i) === "following"),
    },
  ].filter((group) => group.items.length);
}
export function tasksFor(ctx) {
  const { data, runs } = ctx;
  const items = [];
  for (const r of runs) {
    if (
      !activeState(r.state) ||
      (r.id === "R3" &&
        r.tid === "I1" &&
        r.state === "NEEDS_APPROVAL" &&
        !r.decision)
    )
      continue;
    items.push({
      id: r.id,
      title: r.claim,
      thread: r.tid,
      status:
        r.state === "NEEDS_APPROVAL"
          ? "Review plan"
          : r.state === "QUEUED"
            ? "Queued"
            : "Running",
      run: r.id,
    });
  }
  for (const s of data.studies || [])
    if (
      s.assessment?.requestReview &&
      s.ideaDigest &&
      !s.ideaDecision &&
      !s.replayOf &&
      s.state === "COMPLETE"
    )
      items.push({
        id: s.id,
        thread: s.threadId,
        title: s.title,
        idea: s,
        status: "Review idea",
      });
  for (const j of data.turns) {
    if (!activeState(j.state) || j.goalId) continue;
    items.push({
      id: j.id,
      title: data.threads.find((t) => t.id === j.threadId)?.question,
      thread: j.threadId,
      status: j.state === "RUNNING" ? "Working" : "Queued",
    });
  }
  for (const d of data.discussions || []) {
    if (!d.task || d.resolved) continue;
    const t = data.threads.find((x) => x.id === d.threadId);
    const message = t?.messages[d.sourceIndex];
    const target =
      message?.turn || (d.sourceIndex != null ? "m" + d.sourceIndex : null);
    items.push({
      id: d.id,
      title: d.text,
      thread: d.threadId + (target ? "/" + target : ""),
      run: d.runId,
      status: "Follow up",
      manual: true,
      anchor: d.anchor,
    });
  }
  for (const g of data.goals || []) {
    if (!["Running", "Scheduled"].includes(g.status)) continue;
    items.push({
      id: g.id,
      title: g.text,
      thread: g.threadId,
      status:
        ["chats", "changes"].includes(g.cadence) && g.status === "Scheduled"
          ? "Watching"
          : g.status,
      goal: true,
    });
  }
  return items;
}
