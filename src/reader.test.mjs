import { test } from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import {
  diagnostics,
  eventField,
  listSessions,
  sessionPage,
  codexHome,
} from "./reader.mjs";
import { mergeEvents } from "./events.mjs";

const id = "11111111-1111-4111-8111-111111111111";
const other = "22222222-2222-4222-8222-222222222222";
const record = (payload) =>
  JSON.stringify({ timestamp: "2026-01-01T01:00:00Z", ...payload }) + "\n";

async function fixture(run) {
  const home = await fs.mkdtemp(
    path.join(os.tmpdir(), "codex-inspector-test-"),
  );
  try {
    await fs.mkdir(path.join(home, "sessions", "2026", "01", "01"), {
      recursive: true,
    });
    await run(home);
  } finally {
    await fs.rm(home, { recursive: true, force: true });
  }
}

test("lists sessions and pages every completed event without crossing a UTF-8 boundary", async () =>
  fixture(async (home) => {
    const file = path.join(
      home,
      "sessions",
      "2026",
      "01",
      "01",
      "session.jsonl",
    );
    const meta = record({
      type: "session_meta",
      payload: {
        id,
        cwd: "/sample",
        timestamp: "2026-01-01T00:00:00Z",
        git: { branch: "main" },
      },
    });
    const lines = Array.from({ length: 30 }, (_, index) =>
      record({
        type: "event_msg",
        payload: {
          type: "item_completed",
          item: {
            type: "CommandExecution",
            status: index === 3 ? "failed" : "completed",
            exit_code: index === 3 ? 1 : 0,
            command: ["echo", "日本語", String(index)],
            aggregated_output: `result ${index}`,
          },
        },
      }),
    );
    await fs.writeFile(file, meta + "\n" + lines.join(""));
    await fs.writeFile(
      path.join(home, "session_index.jsonl"),
      record({ id, thread_name: "Sample session" }),
    );
    const listed = await listSessions(home);
    assert.equal(listed.rows.length, 1);
    assert.equal(listed.rows[0].title, "Sample session");
    assert.equal(listed.rows[0].failures, 1);
    assert.equal(listed.rows[0].partial, false);
    let cursor = 0;
    const events = [];
    while (true) {
      const page = await sessionPage(listed.rows[0], cursor);
      events.push(...page.events);
      if (!page.hasMore) break;
      assert.ok(page.next > cursor);
      cursor = page.next;
    }
    assert.equal(events.length, 30);
    assert.equal(events.filter((event) => event.status === "error").length, 1);
    assert.match(events[29].input, /日本語 29/);
  }));

test("leaves an unfinished line for a later read and rejects replaced sessions", async () =>
  fixture(async (home) => {
    const file = path.join(
      home,
      "sessions",
      "2026",
      "01",
      "01",
      "session.jsonl",
    );
    await fs.writeFile(
      file,
      record({ type: "session_meta", payload: { id } }) + '{"type":"event_msg"',
    );
    const { rows } = await listSessions(home);
    const page = await sessionPage(rows[0]);
    assert.equal(page.partial, true);
    assert.equal(page.hasMore, false);
    await fs.writeFile(
      file,
      record({ type: "session_meta", payload: { id: other } }),
    );
    await assert.rejects(sessionPage(rows[0]), /session_changed/);
  }));

test("reads only runtime log rows for the exact session ID and pages results", async () =>
  fixture(async (home) => {
    const db = path.join(home, "logs_2.sqlite");
    const statements = [
      "CREATE TABLE logs(id INTEGER PRIMARY KEY, ts INTEGER, ts_nanos INTEGER, level TEXT, feedback_log_body TEXT, thread_id TEXT);",
    ];
    for (let n = 0; n < 35; n++)
      statements.push(
        `INSERT INTO logs VALUES(${n + 1},${n + 1},0,'WARN','sample', '${id}');`,
      );
    statements.push(
      `INSERT INTO logs VALUES(100,1,0,'WARN','other session','${other}');`,
    );
    try {
      execFileSync("sqlite3", [db, statements.join("")]);
    } catch (error) {
      if (error.code === "ENOENT") return;
      throw error;
    }
    const first = await diagnostics(home, id);
    assert.equal(first.status, "ok");
    assert.equal(first.rows.length, 30);
    assert.ok(first.rows.every((row) => row.message === "sample"));
    const second = await diagnostics(home, id, first.next);
    assert.equal(second.rows.length, 5);
    assert.equal(second.next, null);
    await assert.rejects(diagnostics(home, "x' OR 1=1--"), /invalid_session/);
  }));

test("requires an absolute custom Codex home", () => {
  assert.throws(() => codexHome("relative"), /invalid_home/);
  assert.equal(codexHome("/tmp/sample"), "/tmp/sample");
});

test("keeps environment instructions out of session title and identifies them in the timeline", async () =>
  fixture(async (home) => {
    const file = path.join(
      home,
      "sessions",
      "2026",
      "01",
      "01",
      "session.jsonl",
    );
    const raw = (text) =>
      record({
        type: "response_item",
        payload: {
          type: "message",
          role: "user",
          content: [{ type: "input_text", text }],
        },
      });
    await fs.writeFile(
      file,
      record({ type: "session_meta", payload: { id } }) +
        raw("# AGENTS.md instructions for /sample\nSecret-free sample") +
        raw("Investigate the sample"),
    );
    const { rows } = await listSessions(home);
    assert.equal(rows[0].title, "Investigate the sample");
    const page = await sessionPage(rows[0]);
    assert.equal(page.events[0].kind, "instruction");
    assert.equal(page.events[1].kind, "message");
  }));

test("pairs raw and completed messages across pages without collapsing repeated messages", () => {
  const time = "2026-01-01T01:00:00Z";
  const raw = {
    kind: "message",
    actor: "user",
    body: "Again",
    time,
    legacy: true,
    id: "raw",
  };
  const completed = {
    kind: "message",
    actor: "user",
    body: "Again",
    time,
    id: "complete",
  };
  let events = mergeEvents([], [raw]);
  events = mergeEvents(events, [completed]);
  assert.equal(events.length, 1);
  assert.equal(events[0].id, "complete");
  events = mergeEvents(events, [
    { ...raw, id: "raw2" },
    { ...completed, id: "complete2" },
  ]);
  assert.equal(events.length, 2);
  assert.equal(events[1].id, "complete2");
});

test("loads a long event field in chunks without losing the remainder", async () =>
  fixture(async (home) => {
    const file = path.join(
      home,
      "sessions",
      "2026",
      "01",
      "01",
      "session.jsonl",
    );
    const output = "日本語 sample\n".repeat(4000);
    const meta = record({ type: "session_meta", payload: { id } });
    const command = record({
      type: "event_msg",
      payload: {
        type: "item_completed",
        item: {
          type: "CommandExecution",
          status: "failed",
          exit_code: 1,
          command: ["sample"],
          aggregated_output: output,
        },
      },
    });
    await fs.writeFile(file, meta + command);
    const { rows } = await listSessions(home);
    const page = await sessionPage(rows[0]);
    assert.match(page.events[0].output, /\[truncated\]$/);
    let cursor = 0;
    let text = "";
    do {
      const chunk = await eventField(
        rows[0],
        page.events[0].recordOffset,
        "output",
        cursor,
      );
      text += chunk.text;
      cursor = chunk.next;
    } while (cursor !== null);
    assert.equal(text, output);
    await assert.rejects(
      eventField(rows[0], page.events[0].recordOffset, "cwd", 0),
      /invalid_cursor/,
    );
  }));

test("reads a record larger than a page and reports a record beyond the safety limit", async () =>
  fixture(async (home) => {
    const file = path.join(
      home,
      "sessions",
      "2026",
      "01",
      "01",
      "session.jsonl",
    );
    const meta = record({ type: "session_meta", payload: { id } });
    const event = (value) =>
      record({
        type: "event_msg",
        payload: {
          type: "item_completed",
          item: {
            type: "CommandExecution",
            status: "failed",
            exit_code: 1,
            command: ["sample"],
            aggregated_output: value,
          },
        },
      });
    await fs.writeFile(
      file,
      meta +
        event("x".repeat(1200000)) +
        event("y".repeat(4300000)) +
        event("after"),
    );
    const { rows } = await listSessions(home);
    let cursor = 0;
    let sawLarge = false;
    let sawSkipped = false;
    let sawAfter = false;
    for (let i = 0; i < 10; i++) {
      const page = await sessionPage(rows[0], cursor);
      if (page.events.some((item) => item.output?.startsWith("xxxx"))) {
        sawLarge = true;
        const first = await eventField(
          rows[0],
          page.events[0].recordOffset,
          "output",
          0,
        );
        assert.equal(first.text.length, 24000);
        assert.equal(first.next, 24000);
      }
      if (page.events.some((item) => item.output === "after")) sawAfter = true;
      sawSkipped ||= page.skipped;
      if (!page.hasMore) break;
      assert.ok(page.next > cursor);
      cursor = page.next;
    }
    assert.equal(sawLarge, true);
    assert.equal(sawSkipped, true);
    assert.equal(sawAfter, true);
  }));
