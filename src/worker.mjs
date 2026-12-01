import {
  codexHome,
  diagnostics,
  eventField,
  listSessions,
  readTimeline,
  timelinePage,
} from "./reader.mjs";

export default function activate(orca) {
  let index = null;
  let home = null;
  const timelines = new Map();

  async function loadIndex(force = false) {
    const configured = await orca.settings.get("codexHome");
    const currentHome = codexHome(configured);
    if (force || !index || currentHome !== home) {
      home = currentHome;
      const pending = listSessions(currentHome);
      index = pending;
      try {
        return await pending;
      } catch (error) {
        if (index === pending) index = null;
        throw error;
      }
    }
    return index;
  }

  async function readSession(id, read) {
    const data = await loadIndex();
    const session = data.rows.find((row) => row.id === id);
    if (!session) throw new Error("session_not_found");
    try {
      return await read(session);
    } catch (error) {
      if (!["ENOENT", "ENOTDIR"].includes(error.code) &&
          error.message !== "session_changed")
        throw error;
      const updated = await loadIndex(true);
      const moved = updated.rows.find((row) => row.id === id);
      if (!moved || moved.file === session.file) throw error;
      return read(moved);
    }
  }

  function timelineKey(id, { size, dev, ino, mtimeMs }) {
    return JSON.stringify([id, size, dev, ino, mtimeMs]);
  }

  orca.panels.handle("sessions.list", async (input = {}) => {
    const data = await loadIndex(Boolean(input.refresh));
    let workspacePath = null;
    try {
      const context = await orca.host.call("workspace.readContext", {});
      const workspaces = await orca.host.call("workspace.list", {});
      workspacePath =
        workspaces.workspaces.find(
          (row) =>
            row.id === context?.workspaceId &&
            (row.hostId === "local" || row.hostId == null),
        )?.path || null;
    } catch {}
    const query =
      typeof input.query === "string"
        ? input.query.toLocaleLowerCase().slice(0, 200).trim()
        : "";
    const filter = ["all", "issues", "current"].includes(input.filter)
      ? input.filter
      : "all";
    const cursor =
      Number.isSafeInteger(input.cursor) && input.cursor >= 0
        ? input.cursor
        : 0;
    const rows = data.rows.filter((row) => {
      const matchesText =
        !query ||
        [row.title, row.cwd, row.branch, row.id].some((value) =>
          value.toLocaleLowerCase().includes(query),
        );
      const matchesFilter =
        filter === "issues"
          ? row.failures > 0
          : filter === "current"
            ? Boolean(workspacePath && row.cwd === workspacePath)
            : true;
      return matchesText && matchesFilter;
    });
    return {
      sessions: rows.slice(cursor, cursor + 80).map(({ file, ...row }) => row),
      next: cursor + 80 < rows.length ? cursor + 80 : null,
      partialIndex: data.limited,
      unreadable: data.unreadable,
      accessProblem: data.accessProblem,
      workspaceAvailable: Boolean(workspacePath),
      incompleteFailures:
        filter === "issues" && data.rows.some((row) => row.partial),
    };
  });

  orca.panels.handle("sessions.page", async (input = {}) => {
    return readSession(input.id, async (session) => {
      const snapshot = input.timeline ?? null;
      const cached = snapshot && timelines.get(timelineKey(session.id, snapshot));
      // An evicted snapshot can be rebuilt up to the original byte boundary.
      const timeline = cached || await readTimeline(session, snapshot);
      const page = await timelinePage(session, timeline, snapshot ? input.cursor : 0);
      if (page.hasMore && !cached) {
        timelines.set(timelineKey(session.id, timeline.snapshot), timeline);
        if (timelines.size > 8) timelines.delete(timelines.keys().next().value);
      }
      if (snapshot) return page;
      const anchors = Array.isArray(input.anchors) ? input.anchors.slice(0, 2) : [];
      const through = anchors.reduce(
        (last, offset) =>
          Math.max(last, timeline.rows.findIndex((row) => row.offset === offset) + 1),
        0,
      );
      return { ...page, timeline: timeline.snapshot, through };
    });
  });

  orca.panels.handle("sessions.logs", async (input = {}) => {
    const data = await loadIndex();
    if (!data.rows.some((row) => row.id === input.id))
      throw new Error("session_not_found");
    return diagnostics(home, input.id, input.before ?? null);
  });

  orca.panels.handle("sessions.field", async (input = {}) => {
    return readSession(input.id, (session) =>
      eventField(session, input.offset, input.field, input.start ?? 0, input.recordKey),
    );
  });
}
