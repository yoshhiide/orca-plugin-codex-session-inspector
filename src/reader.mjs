import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { promisify } from "node:util";
import { mergeEvents } from "./events.mjs";

const execFileAsync = promisify(execFile);
const HEAD_BYTES = 256 * 1024;
const PAGE_BYTES = 1024 * 1024;
const MAX_RECORD_BYTES = 4 * 1024 * 1024;
const MAX_FILES = 3000;
const TEXT_LIMIT = 4000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function short(value, limit = TEXT_LIMIT) {
  if (typeof value === "string")
    return value.length > limit
      ? value.slice(0, limit) + "\n… [truncated]"
      : value;
  if (value == null) return "";
  try {
    return short(JSON.stringify(value, null, 2), limit);
  } catch {
    return "";
  }
}

function textContent(value) {
  if (typeof value === "string") return value;
  if (!Array.isArray(value)) return short(value);
  return value
    .map((part) => {
      if (typeof part === "string") return part;
      if (part && typeof part.text === "string") return part.text;
      if (part && /image/i.test(String(part.type))) return "[image]";
      return "";
    })
    .filter(Boolean)
    .join("\n");
}

function durationText(value) {
  if (typeof value === "number")
    return value >= 0 ? `${(value / 1000).toFixed(2)} s` : "";
  if (value && typeof value === "object" && typeof value.secs === "number") {
    return `${(value.secs + (value.nanos || 0) / 1e9).toFixed(2)} s`;
  }
  return "";
}

function eventFrom(record, ordinal, textLimit = TEXT_LIMIT) {
  const p = record?.payload;
  if (!p || typeof p !== "object") return null;
  const time = typeof record.timestamp === "string" ? record.timestamp : null;
  const base = {
    id: String(ordinal),
    time,
    source: "session",
    status: "unknown",
    duration: "",
    recordId: typeof p.id === "string" ? p.id : null,
  };
  if (record.type === "event_msg" && p.type === "item_completed") {
    const item = p.item || {};
    const status =
      item.status === "failed" ||
      (typeof item.exit_code === "number" && item.exit_code !== 0)
        ? "error"
        : item.status === "completed"
          ? "success"
          : "unknown";
    const common = {
      ...base,
      status,
      duration: durationText(item.duration),
      recordId: typeof item.id === "string" ? item.id : null,
    };
    if (item.type === "UserMessage" || item.type === "AgentMessage") {
      const body = textContent(item.content);
      return {
        ...common,
        kind: "message",
        actor: item.type === "UserMessage" ? "user" : "assistant",
        summary: short(body, 200),
        body: short(body, textLimit),
      };
    }
    if (item.type === "CommandExecution") {
      const input = Array.isArray(item.command)
        ? item.command.join(" ")
        : short(item.command);
      return {
        ...common,
        kind: "command",
        summary: short(input, 200),
        input: short(input, textLimit),
        output: short(item.aggregated_output, textLimit),
        exitCode: typeof item.exit_code === "number" ? item.exit_code : null,
      };
    }
    if (item.type === "McpToolCall") {
      const name = [item.server, item.tool].filter(Boolean).join(" · ");
      return {
        ...common,
        kind: "tool",
        summary: short(name, 200),
        input: short(item.arguments, textLimit),
        output: short(item.result, textLimit),
      };
    }
    if (item.type === "FileChange")
      return {
        ...common,
        kind: "change",
        summary: "File change",
        input: short(item.changes, textLimit),
        output: short(item.stderr || item.stdout, textLimit),
      };
    if (item.type === "SubAgentActivity")
      return {
        ...common,
        kind: "agent",
        summary: short(item.kind || "Subagent", 200),
        input: short(item.agent_path, textLimit),
      };
    if (item.type === "ContextCompaction")
      return { ...common, kind: "context", summary: "Context compaction" };
    if (item.type === "Reasoning") return null;
    return {
      ...common,
      kind: "other",
      summary: short(item.type || "Event", 200),
      output: short(item, textLimit),
    };
  }
  if (record.type === "event_msg" && p.type === "turn_aborted")
    return {
      ...base,
      kind: "interrupted",
      status: "error",
      summary: "Turn interrupted",
      output: short(p.reason, textLimit),
    };
  if (
    record.type === "event_msg" &&
    ["user_message", "agent_message"].includes(p.type)
  ) {
    const body = short(p.message || p.text || "", textLimit);
    return {
      ...base,
      kind: "message",
      actor: p.type === "user_message" ? "user" : "assistant",
      summary: short(body, 200),
      body,
    };
  }
  // Raw response records are kept alongside completed items because older recordings and
  // interrupted turns may not contain a matching completion event.
  if (
    record.type === "response_item" &&
    p.type === "message" &&
    ["user", "assistant"].includes(p.role)
  ) {
    const body = short(textContent(p.content), textLimit);
    if (
      p.role === "user" &&
      (/^# AGENTS\.md instructions(?:\s|$)/.test(body) ||
        /^<environment_context>/.test(body))
    ) {
      return {
        ...base,
        legacy: true,
        kind: "instruction",
        summary: body.split("\n")[0],
        body,
      };
    }
    return {
      ...base,
      legacy: true,
      kind: "message",
      actor: p.role,
      summary: short(body, 200),
      body,
    };
  }
  if (
    record.type === "response_item" &&
    ["function_call", "custom_tool_call"].includes(p.type)
  ) {
    return {
      ...base,
      legacy: true,
      kind: "tool",
      summary: short(p.name || "Tool", 200),
      input: short(p.arguments || p.input, textLimit),
    };
  }
  if (
    record.type === "response_item" &&
    ["function_call_output", "custom_tool_call_output"].includes(p.type)
  ) {
    return {
      ...base,
      legacy: true,
      kind: "tool",
      summary: short(p.name || "Tool result", 200),
      output: short(p.output, textLimit),
    };
  }
  return null;
}

async function readChunk(file, offset = 0, budget = PAGE_BYTES) {
  const handle = await fs.open(file, "r");
  try {
    const stat = await handle.stat();
    if (offset < 0 || offset > stat.size) throw new Error("stale_cursor");
    let position = offset;
    let buffer = Buffer.alloc(0);
    let overlong = false;
    while (position < stat.size && buffer.length < budget) {
      const chunk = Buffer.alloc(
        Math.min(65536, stat.size - position, budget - buffer.length),
      );
      const { bytesRead } = await handle.read(chunk, 0, chunk.length, position);
      if (!bytesRead) break;
      buffer = Buffer.concat([buffer, chunk.subarray(0, bytesRead)]);
      position += bytesRead;
    }
    let end = buffer.lastIndexOf(10);
    if (end < 0 && buffer.length && position < stat.size) {
      // A record may exceed the page budget. Read it up to the record limit so it
      // can still be displayed and expanded, and skip only genuinely oversized rows.
      while (position < stat.size && buffer.length < MAX_RECORD_BYTES) {
        const chunk = Buffer.alloc(
          Math.min(
            65536,
            stat.size - position,
            MAX_RECORD_BYTES - buffer.length,
          ),
        );
        const { bytesRead } = await handle.read(
          chunk,
          0,
          chunk.length,
          position,
        );
        if (!bytesRead) break;
        const newline = chunk.subarray(0, bytesRead).indexOf(10);
        const count = newline >= 0 ? newline + 1 : bytesRead;
        buffer = Buffer.concat([buffer, chunk.subarray(0, count)]);
        position += count;
        if (newline >= 0) break;
      }
      end = buffer.lastIndexOf(10);
      if (end < 0 && buffer.length >= MAX_RECORD_BYTES) {
        overlong = true;
        return {
          lines: [],
          next: position,
          size: stat.size,
          overlong,
          partial: false,
        };
      }
    }
    if (end < 0)
      return {
        lines: [],
        next: offset,
        size: stat.size,
        overlong,
        partial: buffer.length > 0,
      };
    const consumed = end + 1;
    return {
      lines: buffer
        .subarray(0, consumed)
        .toString("utf8")
        .split("\n")
        .slice(0, -1),
      next: offset + consumed,
      size: stat.size,
      overlong,
      partial: offset + consumed < stat.size && position === stat.size,
    };
  } finally {
    await handle.close();
  }
}

async function filesUnder(root) {
  const result = [];
  const queue = [root];
  let missing = false;
  let limited = false;
  while (queue.length) {
    const dir = queue.shift();
    let entries;
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch (error) {
      if (error.code !== "ENOENT") missing = true;
      continue;
    }
    for (const entry of entries) {
      if (entry.isDirectory()) queue.push(path.join(dir, entry.name));
      else if (entry.isFile() && entry.name.endsWith(".jsonl"))
        result.push(path.join(dir, entry.name));
      if (result.length >= MAX_FILES) {
        limited = true;
        break;
      }
    }
    if (limited) break;
  }
  return { files: result, missing, limited };
}

async function readTitles(home) {
  try {
    const page = await readChunk(
      path.join(home, "session_index.jsonl"),
      0,
      8 * PAGE_BYTES,
    );
    const titles = new Map();
    for (const line of page.lines) {
      try {
        const row = JSON.parse(line);
        if (UUID.test(row.id) && typeof row.thread_name === "string")
          titles.set(row.id, short(row.thread_name, 180));
      } catch {}
    }
    return titles;
  } catch {
    return new Map();
  }
}

export async function listSessions(home) {
  const trees = await Promise.all([
    filesUnder(path.join(home, "sessions")),
    filesUnder(path.join(home, "archived_sessions")),
  ]);
  const titles = await readTitles(home);
  const candidates = trees.flatMap((tree) => tree.files);
  const rows = [];
  let unreadable = 0;
  let next = 0;
  async function scan() {
    while (next < candidates.length) {
      const file = candidates[next++];
      try {
        const stat = await fs.stat(file);
        const page = await readChunk(file, 0, HEAD_BYTES);
        let meta = null;
        let failures = 0;
        let userText = "";
        let modern = false;
        for (const line of page.lines) {
          try {
            const record = JSON.parse(line);
            if (record.type === "session_meta") meta = record.payload;
            if (
              record.type === "event_msg" &&
              record.payload?.type === "item_completed"
            )
              modern = true;
            const event = eventFrom(record, 0);
            if (event?.status === "error") failures++;
            if (!userText && event?.actor === "user") userText = event.summary;
          } catch {}
        }
        if (!UUID.test(meta?.id || "")) continue;
        rows.push({
          id: meta.id,
          title: titles.get(meta.id) || short(userText, 180) || meta.id,
          cwd: short(meta.cwd, 1024),
          branch: short(meta.git?.branch, 200),
          updatedAt: stat.mtimeMs,
          createdAt: meta.timestamp || null,
          failures,
          partial: page.next < stat.size,
          modern,
          file,
          size: stat.size,
        });
      } catch {
        unreadable++;
      }
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(8, candidates.length) }, () => scan()),
  );
  rows.sort((a, b) => b.updatedAt - a.updatedAt);
  return {
    rows,
    unreadable,
    limited: trees.some((tree) => tree.limited),
    accessProblem: trees.some((tree) => tree.missing),
  };
}

export async function sessionPage(session, offset = 0, limit = 12) {
  if (!Number.isSafeInteger(offset) || offset < 0)
    throw new Error("invalid_cursor");
  const first = await readChunk(session.file, 0, HEAD_BYTES);
  let valid = false;
  for (const line of first.lines) {
    try {
      const record = JSON.parse(line);
      if (record.type === "session_meta" && record.payload?.id === session.id)
        valid = true;
    } catch {}
  }
  if (!valid) throw new Error("session_changed");
  const page = await readChunk(session.file, offset);
  const records = [];
  let invalid = 0;
  let consumed = offset;
  for (let index = 0; index < page.lines.length; index++) {
    const line = page.lines[index];
    if (!line.trim()) {
      consumed += Buffer.byteLength(line) + 1;
      continue;
    }
    try {
      const record = JSON.parse(line);
      const event = eventFrom(record, `${offset}-${index}`);
      if (event) {
        if (records.length >= limit) break;
        event.recordOffset = consumed;
        records.push(event);
      }
    } catch {
      invalid++;
    }
    consumed += Buffer.byteLength(line) + 1;
  }
  const events = records;
  const next = page.overlong ? page.next : consumed;
  return {
    events,
    next,
    hasMore: next < page.size && (!page.partial || next < page.next),
    partial: page.partial && next === page.next,
    skipped: page.overlong,
    invalid,
  };
}

function checkTimelineFile(stat, snapshot) {
  if (
    !Number.isSafeInteger(snapshot.size) ||
    snapshot.size < 0 ||
    !Number.isFinite(snapshot.mtimeMs) ||
    stat.dev !== snapshot.dev ||
    stat.ino !== snapshot.ino ||
    stat.size < snapshot.size ||
    (stat.size === snapshot.size && stat.mtimeMs !== snapshot.mtimeMs)
  ) {
    throw new Error("session_changed");
  }
}

export async function readTimeline(session, snapshot = null) {
  const handle = await fs.open(session.file, "r");
  try {
    const stat = await handle.stat();
    if (snapshot) checkTimelineFile(stat, snapshot);
    const { size, dev, ino, mtimeMs } = snapshot ?? stat;
    const rows = [];
    let recent = [];
    let fragments = [];
    let length = 0;
    let offset = 0;
    let valid = false;
    let invalid = 0;
    let skipped = false;

    function remember(event) {
      const milliseconds = Date.parse(event.time);
      rows.push({
        offset: event.recordOffset,
        length: event.recordLength,
        milliseconds: Number.isFinite(milliseconds) ? milliseconds : -Infinity,
        fraction: Number.isFinite(milliseconds)
          ? event.time.match(/:\d{2}\.\d{3}(\d+)/)?.[1].replace(/0+$/, "") || ""
          : "",
      });
    }

    if (size) {
      // Fix the read boundary so concurrent appends belong to the next refresh.
      const stream = handle.createReadStream({ end: size - 1, autoClose: false });
      for await (let chunk of stream) {
        while (chunk.length) {
          const newline = chunk.indexOf(10);
          const end = newline < 0 ? chunk.length : newline;
          length += end;
          if (length <= MAX_RECORD_BYTES) fragments.push(chunk.subarray(0, end));
          else fragments = [];
          if (newline < 0) break;
          if (length > MAX_RECORD_BYTES) {
            skipped = true;
          } else {
            const line = Buffer.concat(fragments, length).toString("utf8");
            if (line.trim()) {
              let event;
              try {
                const record = JSON.parse(line);
                if (
                  record?.type === "session_meta" &&
                  record.payload?.id === session.id
                )
                  valid = true;
                event = eventFrom(record, String(offset));
              } catch {
                invalid++;
              }
              if (event) {
                event.recordOffset = offset;
                event.recordLength = length;
                // Keep the existing six-event pairing window in file order.
                recent = mergeEvents(recent, [event]);
                if (recent.length > 6) remember(recent.shift());
              }
            }
          }
          offset += length + 1;
          fragments = [];
          length = 0;
          chunk = chunk.subarray(newline + 1);
        }
      }
    }
    if (!valid) throw new Error("session_changed");
    recent.forEach(remember);
    rows.sort(
      (a, b) =>
        b.milliseconds - a.milliseconds ||
        (a.fraction < b.fraction ? 1 : a.fraction > b.fraction ? -1 : 0) ||
        b.offset - a.offset,
    );
    return {
      rows,
      snapshot: { size, dev, ino, mtimeMs },
      partial: length > 0,
      skipped,
      invalid,
    };
  } finally {
    await handle.close();
  }
}

export async function timelinePage(session, timeline, cursor = 0) {
  if (!Number.isSafeInteger(cursor) || cursor < 0)
    throw new Error("invalid_cursor");
  const page = timeline.rows.slice(cursor, cursor + 12);
  const handle = await fs.open(session.file, "r");
  try {
    checkTimelineFile(await handle.stat(), timeline.snapshot);
    const events = [];
    for (const { offset, length } of page) {
      const buffer = Buffer.alloc(length);
      let position = 0;
      while (position < length) {
        const { bytesRead } = await handle.read(
          buffer,
          position,
          length - position,
          offset + position,
        );
        if (!bytesRead) throw new Error("session_changed");
        position += bytesRead;
      }
      const line = buffer.toString("utf8");
      const event = eventFrom(JSON.parse(line), String(offset));
      if (!event) throw new Error("session_changed");
      event.recordOffset = offset;
      event.recordKey = createHash("sha256").update(line).digest("hex");
      events.push(event);
    }
    const next = cursor + page.length;
    return {
      events,
      next,
      hasMore: next < timeline.rows.length,
      partial: timeline.partial,
      skipped: timeline.skipped,
      invalid: timeline.invalid,
    };
  } finally {
    await handle.close();
  }
}

export async function eventField(session, offset, field, start = 0, recordKey) {
  if (
    !Number.isSafeInteger(offset) ||
    offset < 0 ||
    !Number.isSafeInteger(start) ||
    start < 0 ||
    !["input", "output", "body"].includes(field)
  )
    throw new Error("invalid_cursor");
  const first = await readChunk(session.file, 0, HEAD_BYTES);
  const valid = first.lines.some((line) => {
    try {
      const record = JSON.parse(line);
      return (
        record.type === "session_meta" && record.payload?.id === session.id
      );
    } catch {
      return false;
    }
  });
  if (!valid) throw new Error("session_changed");
  const page = await readChunk(session.file, offset, PAGE_BYTES);
  if (!page.lines.length) throw new Error("record_unavailable");
  const line = page.lines[0];
  if (recordKey && createHash("sha256").update(line).digest("hex") !== recordKey)
    throw new Error("record_unavailable");
  let event;
  try {
    event = eventFrom(
      JSON.parse(line),
      String(offset),
      Number.MAX_SAFE_INTEGER,
    );
  } catch {
    throw new Error("record_unavailable");
  }
  const value = event?.[field];
  if (typeof value !== "string" || start > value.length)
    throw new Error("record_unavailable");
  const text = value.slice(start, start + 24000);
  const next = start + text.length < value.length ? start + text.length : null;
  return { text, next };
}

export async function diagnostics(home, id, before = null) {
  if (!UUID.test(id)) throw new Error("invalid_session");
  if (before !== null && (!Number.isSafeInteger(before) || before <= 0))
    throw new Error("invalid_cursor");
  const file = path.join(home, "logs_2.sqlite");
  try {
    await fs.access(file);
  } catch {
    return { status: "missing", rows: [] };
  }
  const sql = `SELECT id, ts, ts_nanos, level, substr(feedback_log_body,1,4000) AS message, length(feedback_log_body) > 4000 AS truncated FROM logs WHERE thread_id = '${id}' ${before === null ? "" : `AND id < ${before}`} ORDER BY id DESC LIMIT 31;`;
  try {
    // sqlite3's read-only mode respects the database's WAL; the UUID is strictly validated.
    const { stdout } = await execFileAsync(
      "sqlite3",
      ["-readonly", "-json", file, sql],
      { timeout: 5000, maxBuffer: 1024 * 1024, windowsHide: true },
    );
    const rows = stdout.trim() ? JSON.parse(stdout) : [];
    const more = rows.length > 30;
    if (more) rows.pop();
    return { status: "ok", rows, next: more ? rows.at(-1).id : null };
  } catch (error) {
    if (error.code === "ENOENT")
      return { status: "sqlite_unavailable", rows: [] };
    return { status: "unavailable", rows: [] };
  }
}

export function codexHome(setting) {
  const candidate =
    typeof setting === "string" && setting.trim()
      ? setting.trim()
      : process.env.CODEX_HOME || path.join(os.homedir(), ".codex");
  if (!path.isAbsolute(candidate)) throw new Error("invalid_home");
  return path.normalize(candidate);
}
