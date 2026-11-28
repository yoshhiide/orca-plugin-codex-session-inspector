import {
  codexHome,
  diagnostics,
  eventField,
  listSessions,
  sessionPage,
} from "./reader.mjs";

export default function activate(orca) {
  let index = null;
  let home = null;

  async function loadIndex(force = false) {
    const configured = await orca.settings.get("codexHome");
    const currentHome = codexHome(configured);
    if (force || !index || currentHome !== home) {
      home = currentHome;
      index = await listSessions(home);
    }
    return index;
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
    const data = await loadIndex();
    const session = data.rows.find((row) => row.id === input.id);
    if (!session) throw new Error("session_not_found");
    return sessionPage(session, input.cursor ?? 0);
  });

  orca.panels.handle("sessions.logs", async (input = {}) => {
    const data = await loadIndex();
    if (!data.rows.some((row) => row.id === input.id))
      throw new Error("session_not_found");
    return diagnostics(home, input.id, input.before ?? null);
  });

  orca.panels.handle("sessions.field", async (input = {}) => {
    const data = await loadIndex();
    const session = data.rows.find((row) => row.id === input.id);
    if (!session) throw new Error("session_not_found");
    return eventField(session, input.offset, input.field, input.start ?? 0);
  });
}
