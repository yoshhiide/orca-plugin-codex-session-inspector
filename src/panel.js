const ja = String(window.orca?.locale || "")
  .toLowerCase()
  .startsWith("ja");
const copy = ja
  ? {
      heading: "Codex セッション",
      refresh: "一覧を更新",
      search: "セッション・プロジェクトを検索",
      all: "すべて",
      issues: "失敗あり",
      current: "このワークスペース",
      recent: "最近のセッション",
      noSessions:
        "一致するセッションがありません。検索条件を変えるか、Codex homeを確認してください。",
      loading: "読み込み中…",
      failed: "読み取れませんでした。設定と権限を確認して更新してください。",
      workspaceUnavailable: "現在のワークスペースを特定できません。",
      incomplete:
        "一部のセッションは先頭のみ確認しています。失敗が一覧に出ない場合があります。",
      unreadable: "読み取れない履歴があります。",
      limited: "セッション数が多いため一覧は途中までです。",
      back: "‹ セッション一覧",
      timeline: "タイムライン",
      logs: "実行ログ",
      failures: "失敗",
      commands: "コマンド",
      messages: "メッセージ",
      user: "ユーザー",
      assistant: "Codex",
      command: "コマンド実行",
      tool: "ツール",
      change: "ファイル変更",
      agent: "サブエージェント",
      context: "コンテキスト圧縮",
      interrupted: "中断",
      other: "イベント",
      error: "エラー",
      exit: "終了コード",
      unknown: "状態不明",
      input: "入力",
      output: "結果",
      source: "出典 · セッション記録",
      noEvents: "この範囲に表示できるイベントはありません。",
      more: "さらに読み込む",
      tail: "追記中または未完の行があります。更新すると再読込します。",
      skipped: "長すぎる行を読み飛ばしました。",
      invalid: "読み取れない行があります。",
      logsDescription: "このセッションIDと一致する実行ログを表示します。",
      logsNone: "このセッションに対応する実行ログはありません。",
      logsMissing: "Codexの実行ログが見つかりません。",
      logsSqlite:
        "実行ログを表示するには、このマシンで sqlite3 コマンドを利用できる必要があります。",
      logsUnavailable: "実行ログを読み取れませんでした。",
      local: "ローカルの履歴を表示",
      sourceInfo: "取得元について",
      sourceDescription:
        "Codex homeのセッション記録と、IDが一致する実行ログを読み取ります。履歴はこのマシン上で扱います。",
      moreSessions: "さらに表示",
      partial: "先頭のみ確認",
      sourceLog: "出典 · 実行ログ",
      refreshTimeline: "タイムラインを更新",
      timeUnknown: "時刻不明",
    }
  : {
      heading: "Codex sessions",
      refresh: "Refresh sessions",
      search: "Search sessions or projects",
      all: "All",
      issues: "Has failures",
      current: "This workspace",
      recent: "Recent sessions",
      noSessions:
        "No matching sessions. Try another search or check Codex home.",
      loading: "Loading…",
      failed:
        "Could not read the history. Check settings and permissions, then refresh.",
      workspaceUnavailable: "The current workspace is unavailable.",
      incomplete:
        "Some sessions were only partially scanned. Their failures may be missing from this list.",
      unreadable: "Some history could not be read.",
      limited:
        "The session list is incomplete because the scan limit was reached.",
      back: "‹ Sessions",
      timeline: "Timeline",
      logs: "Runtime logs",
      failures: "Failures",
      commands: "Commands",
      messages: "Messages",
      user: "You",
      assistant: "Codex",
      command: "Command",
      tool: "Tool",
      change: "File change",
      agent: "Subagent",
      context: "Context compaction",
      interrupted: "Interrupted",
      other: "Event",
      error: "Error",
      exit: "Exit code",
      unknown: "Status unknown",
      input: "Input",
      output: "Result",
      source: "Source · session record",
      noEvents: "No displayable events in this range.",
      more: "Load more",
      tail: "An unfinished line is being written. Refresh to read it again.",
      skipped: "An oversized line was skipped.",
      invalid: "Some lines could not be read.",
      logsDescription: "Runtime log entries matching this session ID.",
      logsNone: "No runtime logs match this session.",
      logsMissing: "The Codex runtime log was not found.",
      logsSqlite:
        "The sqlite3 command is required to read runtime logs on this machine.",
      logsUnavailable: "The runtime log could not be read.",
      local: "Local history",
      sourceInfo: "About sources",
      sourceDescription:
        "Reads session records from Codex home and runtime log entries with a matching ID. History stays on this machine.",
      moreSessions: "Show more",
      partial: "Partial scan",
      sourceLog: "Source · runtime log",
      refreshTimeline: "Refresh timeline",
      timeUnknown: "Time unavailable",
    };
const $ = (selector) => document.querySelector(selector);
const esc = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        char
      ],
  );
const state = {
  sessions: [],
  session: null,
  cursor: null,
  eventCursor: 0,
  timeline: null,
  events: [],
  logs: [],
  logCursor: null,
  filter: "all",
  eventFilter: "all",
  logFilter: "all",
  query: "",
  expanded: null,
  listRequest: 0,
  detailRequest: 0,
  hasMore: false,
  notices: [],
  currentAvailable: true,
};
function date(value) {
  if (value === null || value === undefined || value === "")
    return copy.timeUnknown;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.valueOf())) return copy.timeUnknown;
  return new Intl.DateTimeFormat(ja ? "ja-JP" : undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(parsed);
}
function badge(session) {
  const count = session.failures;
  if (count)
    return `<span class="pill error">${esc(copy.failures)} ${session.partial ? "≥" : ""}${count}</span>`;
  return session.partial
    ? `<span class="pill">${esc(copy.partial)}</span>`
    : "";
}
function initialize() {
  document.documentElement.lang = ja ? "ja" : "en";
  $("#heading").textContent = copy.heading;
  $("#refresh").setAttribute("aria-label", copy.refresh);
  $("#refresh").title = copy.refresh;
  $("#search").placeholder = copy.search;
  $("#search").setAttribute("aria-label", copy.search);
  $("#list-heading").textContent = copy.recent;
  $("#back").textContent = copy.back;
  $("#refresh-timeline").textContent = copy.refreshTimeline;
  $("#timeline-tab").textContent = copy.timeline;
  $("#logs-tab").textContent = copy.logs;
  $("#logs-description").textContent = copy.logsDescription;
  $("#local-label").textContent = copy.local;
  $("#source-info").textContent = copy.sourceInfo;
  $("#more-sessions").textContent = copy.moreSessions;
  $("#more-events").textContent = copy.more;
  $("#more-logs").textContent = copy.more;
  renderFilters();
  void loadSessions(true);
}
function renderFilters() {
  $("#list-filters").innerHTML = [
    ["all", copy.all],
    ["issues", copy.issues],
    ["current", copy.current],
  ]
    .map(
      ([key, label]) =>
        `<button type="button" class="chip ${state.filter === key ? "active" : ""}" data-list-filter="${key}" aria-pressed="${state.filter === key}">${esc(label)}</button>`,
    )
    .join("");
  $("#event-filters").innerHTML = [
    ["all", copy.all],
    ["errors", copy.failures],
    ["commands", copy.commands],
    ["messages", copy.messages],
  ]
    .map(
      ([key, label]) =>
        `<button type="button" class="filter ${state.eventFilter === key ? "active" : ""}" data-event-filter="${key}" aria-pressed="${state.eventFilter === key}">${esc(label)}</button>`,
    )
    .join("");
  $("#log-filters").innerHTML = [
    ["all", copy.all],
    ["warning", ja ? "警告・エラー" : "Warnings & errors"],
  ]
    .map(
      ([key, label]) =>
        `<button type="button" class="filter ${state.logFilter === key ? "active" : ""}" data-log-filter="${key}" aria-pressed="${state.logFilter === key}">${esc(label)}</button>`,
    )
    .join("");
}
async function loadSessions(refresh = false, append = false) {
  const request = ++state.listRequest;
  if (!append) {
    state.sessions = [];
    state.cursor = null;
    $("#sessions").innerHTML = "";
    $("#no-sessions").textContent = copy.loading;
    $("#no-sessions").classList.remove("hidden");
  }
  try {
    const result = await orca.plugin.request("sessions.list", {
      refresh,
      cursor: append ? state.cursor : 0,
      query: state.query,
      filter: state.filter,
    });
    if (request !== state.listRequest) return;
    state.sessions = append
      ? [...state.sessions, ...result.sessions]
      : result.sessions;
    state.cursor = result.next;
    state.currentAvailable = result.workspaceAvailable;
    const notices = [];
    if (state.filter === "current" && !result.workspaceAvailable)
      notices.push(copy.workspaceUnavailable);
    if (result.incompleteFailures) notices.push(copy.incomplete);
    if (result.unreadable || result.accessProblem)
      notices.push(copy.unreadable);
    if (result.partialIndex) notices.push(copy.limited);
    $("#list-notice").textContent = notices.join(" ");
    $("#list-notice").classList.toggle("hidden", notices.length === 0);
    renderSessions();
  } catch {
    if (request !== state.listRequest) return;
    $("#no-sessions").textContent = copy.failed;
    $("#no-sessions").classList.remove("hidden");
  }
}
function renderSessions() {
  $("#sessions").innerHTML = state.sessions
    .map(
      (session) =>
        `<button type="button" class="session" data-session="${esc(session.id)}"><span class="session-heading"><strong>${esc(session.title)}</strong><span class="session-time">${esc(date(session.updatedAt))}</span></span><span class="session-meta">${esc([session.cwd, session.branch].filter(Boolean).join(" · "))}</span><span class="row">${badge(session)}</span></button>`,
    )
    .join("");
  $("#no-sessions").textContent = copy.noSessions;
  $("#no-sessions").classList.toggle("hidden", state.sessions.length !== 0);
  $("#more-sessions").classList.toggle("hidden", state.cursor === null);
}
async function openSession(id) {
  const session = state.sessions.find((item) => item.id === id);
  if (!session) return;
  state.session = session;
  state.events = [];
  state.logs = [];
  state.logCursor = null;
  state.eventCursor = 0;
  state.timeline = null;
  state.eventFilter = "all";
  state.logFilter = "all";
  state.expanded = null;
  state.notices = [];
  state.hasMore = false;
  $("#list-view").classList.add("hidden");
  $("#detail-view").classList.remove("hidden");
  $("#detail-title").textContent = session.title;
  $("#detail-meta").textContent = [
    session.cwd,
    session.branch,
    date(session.createdAt || session.updatedAt),
  ]
    .filter(Boolean)
    .join(" · ");
  $("#detail-summary").innerHTML = badge(session);
  renderFilters();
  setTab("timeline");
  renderEvents();
  $("#back").focus();
  await loadEvents(true);
}
async function loadEvents(restart = false) {
  const request = ++state.detailRequest;
  const id = state.session.id;
  const scroller = $("#timeline-view").closest(".scroller");
  $("#refresh-timeline").disabled = true;
  $("#more-events").disabled = true;
  $("#events-notice").textContent = copy.loading;
  $("#events-notice").classList.remove("hidden");
  try {
    const expanded = state.events.find((event) => event.id === state.expanded);
    let result = await orca.plugin.request("sessions.page", {
      id,
      cursor: restart ? 0 : state.eventCursor,
      timeline: restart ? null : state.timeline,
      anchors: restart
        ? [state.events.at(-1)?.recordOffset, expanded?.recordOffset].filter(
            Number.isSafeInteger,
          )
        : [],
    });
    if (request !== state.detailRequest || state.session?.id !== id) return;
    let previousTop;
    if (restart) {
      const { timeline, through } = result;
      const target = Math.max(state.events.length, through);
      const events = result.events;
      while (result.hasMore && result.next < target) {
        result = await orca.plugin.request("sessions.page", {
          id,
          cursor: result.next,
          timeline,
        });
        if (request !== state.detailRequest) return;
        events.push(...result.events);
      }
      const previous = new Map(state.events.map((event) => [event.id, event]));
      for (const event of events) {
        const old = previous.get(event.id);
        if (old?.recordKey === event.recordKey && old.fields)
          event.fields = old.fields;
      }
      const stillExpanded = events.find((event) => event.id === state.expanded);
      if (
        stillExpanded &&
        previous.get(stillExpanded.id)?.recordKey === stillExpanded.recordKey
      ) {
        previousTop = document
          .querySelector(`[data-event="${CSS.escape(state.expanded)}"]`)
          ?.getBoundingClientRect().top;
      } else {
        state.expanded = null;
      }
      state.events = events;
      state.timeline = timeline;
      state.notices = [];
    } else {
      state.events.push(...result.events);
    }
    state.eventCursor = result.next;
    state.hasMore = result.hasMore;
    if (result.partial && !state.notices.includes(copy.tail))
      state.notices.push(copy.tail);
    if (result.skipped && !state.notices.includes(copy.skipped))
      state.notices.push(copy.skipped);
    if (result.invalid && !state.notices.includes(copy.invalid))
      state.notices.push(copy.invalid);
    renderEvents();
    if (restart && !$("#timeline-view").classList.contains("hidden")) {
      const currentTop = state.expanded && document
        .querySelector(`[data-event="${CSS.escape(state.expanded)}"]`)
        ?.getBoundingClientRect().top;
      if (previousTop !== undefined && typeof currentTop === "number")
        scroller.scrollTop += currentTop - previousTop;
      else
        scroller.scrollTop = 0;
    }
  } catch {
    if (request !== state.detailRequest) return;
    $("#events-notice").textContent = copy.failed;
    $("#events-notice").classList.remove("hidden");
  } finally {
    if (request === state.detailRequest) {
      $("#refresh-timeline").disabled = false;
      $("#more-events").disabled = false;
    }
  }
}
function renderEvents() {
  const rows = state.events.filter(
    (event) =>
      state.eventFilter === "all" ||
      (state.eventFilter === "errors" && event.status === "error") ||
      (state.eventFilter === "commands" && event.kind === "command") ||
      (state.eventFilter === "messages" && event.kind === "message"),
  );
  const labels = {
    message: null,
    command: copy.command,
    tool: copy.tool,
    change: copy.change,
    agent: copy.agent,
    context: copy.context,
    instruction: ja ? "環境の指示" : "Environment instructions",
    interrupted: copy.interrupted,
    other: copy.other,
  };
  const icons = {
    message: "✦",
    command: "⌘",
    tool: "◇",
    change: "▧",
    agent: "◉",
    context: "↻",
    instruction: "≡",
    interrupted: "×",
    other: "·",
  };
  $("#events").innerHTML = rows
    .map((event) => {
      const title =
        event.kind === "message"
          ? event.actor === "user"
            ? copy.user
            : copy.assistant
          : labels[event.kind] || copy.other;
      const info =
        event.exitCode !== null && event.exitCode !== undefined
          ? `${copy.exit} ${event.exitCode}`
          : event.status === "error"
            ? copy.error
            : event.legacy
              ? ja
                ? "元の記録"
                : "Raw record"
              : "";
      const summary = [event.summary, date(event.time)]
        .filter(Boolean)
        .join(" · ");
      const fields =
        event.kind === "message" || event.kind === "instruction"
          ? fieldHtml(event, "body", "")
          : `${event.input ? fieldHtml(event, "input", copy.input) : ""}${event.output ? fieldHtml(event, "output", copy.output + (event.duration ? " · " + event.duration : "")) : ""}`;
      return `<article class="event"><button type="button" class="event-head" data-event="${esc(event.id)}" aria-expanded="${state.expanded === event.id}"><span class="event-symbol ${event.status === "error" ? "error" : ""}">${icons[event.kind] || "·"}</span><span class="event-main"><span class="row"><span class="event-name">${esc(title)}</span>${info ? `<span class="pill ${event.status === "error" ? "error" : ""}">${esc(info)}</span>` : ""}</span><span class="event-sub">${esc(summary)}</span></span><span class="event-chevron">${state.expanded === event.id ? "⌃" : "⌄"}</span></button>${state.expanded === event.id ? `<div class="event-body">${fields}<div class="source">${esc(copy.source)}</div></div>` : ""}</article>`;
    })
    .join("");
  if (!rows.length)
    $("#events").innerHTML = `<p class="empty">${esc(copy.noEvents)}</p>`;
  $("#events-notice").textContent = state.notices.join(" ");
  $("#events-notice").classList.toggle("hidden", !state.notices.length);
  $("#more-events").classList.toggle("hidden", !state.hasMore);
}
function fieldHtml(event, field, label) {
  const saved = event.fields?.[field];
  const value = saved ? saved.text : event[field];
  const more = saved
    ? saved.next !== null
    : String(value).endsWith("\n… [truncated]");
  const moreLabel = ja ? "続きを表示" : "Show more";
  return `${label ? `<span class="code-label">${esc(label)}</span>` : ""}<pre class="code ${field === "output" && event.status === "error" ? "error" : ""}">${esc(value)}</pre>${more ? `<button class="more-field" type="button" data-field="${field}" data-event-id="${esc(event.id)}">${esc(moreLabel)}</button>` : ""}`;
}
async function loadField(id, field) {
  const event = state.events.find((row) => row.id === id);
  if (!event || !state.session) return;
  const sessionId = state.session.id;
  const saved = event.fields?.[field];
  function currentEvent() {
    if (state.session?.id !== sessionId) return null;
    const current = state.events.find((row) => row.id === id);
    return current?.recordKey === event.recordKey ? current : null;
  }
  try {
    const result = await orca.plugin.request("sessions.field", {
      id: sessionId,
      offset: event.recordOffset,
      recordKey: event.recordKey,
      field,
      start: saved?.next ?? 0,
    });
    const current = currentEvent();
    if (!current || current.fields?.[field] !== saved) return;
    current.fields ||= {};
    current.fields[field] = {
      text: (saved?.text || "") + result.text,
      next: result.next,
    };
    renderEvents();
    document
      .querySelector(
        `[data-field="${field}"][data-event-id="${CSS.escape(id)}"]`,
      )
      ?.focus();
  } catch {
    if (!currentEvent()) return;
    $("#events-notice").textContent = copy.failed;
    $("#events-notice").classList.remove("hidden");
  }
}
function setTab(name) {
  const timeline = name === "timeline";
  for (const [selector, on] of [
    ["#timeline-tab", timeline],
    ["#logs-tab", !timeline],
  ]) {
    $(selector).classList.toggle("active", on);
    $(selector).setAttribute("aria-selected", String(on));
  }
  $("#timeline-view").classList.toggle("hidden", !timeline);
  $("#refresh-timeline").classList.toggle("hidden", !timeline);
  $("#logs-view").classList.toggle("hidden", timeline);
  if (!timeline) void loadLogs();
}
async function loadLogs(append = false) {
  const id = state.session.id;
  if (!append)
    $("#logs").innerHTML = `<p class="empty">${esc(copy.loading)}</p>`;
  try {
    const result = await orca.plugin.request("sessions.logs", {
      id,
      before: append ? state.logCursor : null,
    });
    if (state.session?.id !== id) return;
    if (result.status !== "ok") {
      const message =
        result.status === "missing"
          ? copy.logsMissing
          : result.status === "sqlite_unavailable"
            ? copy.logsSqlite
            : copy.logsUnavailable;
      $("#logs").innerHTML = `<p class="empty">${esc(message)}</p>`;
      return;
    }
    state.logs = append ? [...state.logs, ...result.rows] : result.rows;
    state.logCursor = result.next;
    $("#more-logs").classList.toggle("hidden", state.logCursor === null);
    renderLogs();
  } catch {
    if (state.session?.id === id)
      $("#logs").innerHTML =
        `<p class="empty">${esc(copy.logsUnavailable)}</p>`;
  }
}
function renderLogs() {
  const rows = state.logs
    .filter(
      (row) =>
        state.logFilter === "all" ||
        /^(warn|warning|error)$/i.test(row.level || ""),
    )
    .sort((a, b) => a.ts - b.ts || a.ts_nanos - b.ts_nanos || a.id - b.id);
  const empty =
    state.logFilter === "all"
      ? copy.logsNone
      : ja
        ? "読み込み済みの範囲に警告・エラーはありません。"
        : "No warnings or errors in the loaded entries.";
  $("#logs").innerHTML = rows.length
    ? rows
        .map(
          (row) =>
            `<article class="event"><div class="row"><span class="pill">${esc(row.level)}</span><span class="session-time">${esc(date(Number(row.ts) * 1000))}</span></div><pre class="code" style="margin-top:8px">${esc(row.message)}${row.truncated ? "\n… [truncated]" : ""}</pre><div class="source">${esc(copy.sourceLog)}</div></article>`,
        )
        .join("")
    : `<p class="empty">${esc(empty)}</p>`;
}
document.addEventListener("click", (event) => {
  const session = event.target.closest("[data-session]");
  if (session) void openSession(session.dataset.session);
  const row = event.target.closest("[data-event]");
  if (row) {
    state.expanded =
      state.expanded === row.dataset.event ? null : row.dataset.event;
    renderEvents();
    document
      .querySelector(`[data-event="${CSS.escape(row.dataset.event)}"]`)
      ?.focus();
  }
  const field = event.target.closest("[data-field]");
  if (field) void loadField(field.dataset.eventId, field.dataset.field);
  const listFilter = event.target.closest("[data-list-filter]");
  if (listFilter) {
    state.filter = listFilter.dataset.listFilter;
    renderFilters();
    void loadSessions();
  }
  const eventFilter = event.target.closest("[data-event-filter]");
  if (eventFilter) {
    state.eventFilter = eventFilter.dataset.eventFilter;
    renderFilters();
    renderEvents();
  }
  const logFilter = event.target.closest("[data-log-filter]");
  if (logFilter) {
    state.logFilter = logFilter.dataset.logFilter;
    renderFilters();
    renderLogs();
  }
});
let searchTimer;
$("#search").addEventListener("input", (event) => {
  state.query = event.target.value;
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => void loadSessions(), 180);
});
$("#refresh").onclick = () => void loadSessions(true);
$("#refresh-timeline").onclick = () => void loadEvents(true);
$("#more-sessions").onclick = () => void loadSessions(false, true);
$("#more-events").onclick = () => void loadEvents();
$("#more-logs").onclick = () => void loadLogs(true);
$("#timeline-tab").onclick = () => setTab("timeline");
$("#logs-tab").onclick = () => setTab("logs");
$("#back").onclick = () => {
  const id = state.session?.id;
  state.detailRequest++;
  state.session = null;
  $("#detail-view").classList.add("hidden");
  $("#list-view").classList.remove("hidden");
  document.querySelector(`[data-session="${CSS.escape(id)}"]`)?.focus();
};
$("#source-info").onclick = () => {
  $("#list-notice").textContent = copy.sourceDescription;
  $("#list-notice").classList.remove("hidden");
  if (state.session) {
    $("#logs-description").textContent = copy.sourceDescription;
    setTab("logs");
  }
};
initialize();
