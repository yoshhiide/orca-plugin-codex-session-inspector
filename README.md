# Codex Session Inspector

Inspect local Codex sessions in Orca's right sidebar. Search by session or workspace, follow messages and tool activity in time order, and expand commands to see their recorded output. Runtime log entries are shown when their thread ID matches the session.

![Example session timeline with a failed command expanded](assets/cover.png)

## Install

Install from the Orca Community catalog when available, or choose **Install from GitHub** in Orca and enter `yoshhiide/orca-plugin-codex-session-inspector`. Orca shows the requested access before installation. Open **Codex Session Inspector** from the right sidebar.

Orca 1.4.247 or later is required. The panel follows Orca's theme and uses Japanese when Orca is set to Japanese. All other languages use English; recorded session content is shown as recorded.

## Sources and privacy

The worker reads `sessions/`, `archived_sessions/`, `session_index.jsonl` and `logs_2.sqlite` under Codex home. It uses the configured **Codex home** setting, then the worker's `CODEX_HOME`, then the current user's `~/.codex`. The setting must be an absolute path. Only files accessible on the machine running the worker are included.

Session files may contain private prompts, tool inputs, outputs, paths, credentials or other sensitive information. The plugin reads these files locally and shows the contents in the panel. It does not send them over the network, store copies in plugin storage, or modify the files. Screenshots and test fixtures in this repository use fictional data.

Orca runs the plugin as a `trusted-worker`, a Node process with the current user's access to the machine. It also requests `settings:own` for the Codex home setting and `workspace:read` to match the current workspace. Review those permissions in Orca before enabling the plugin.

## What the panel can show

- The list is sorted by file modification time. Search matches the title, working directory, branch and session ID. The current workspace filter uses the recorded working directory.
- The failure count is based on the first 256 KiB of a session. A partial scan is labelled and the failure filter can miss later failures. Open the timeline and load further pages to inspect the rest.
- The timeline shows the newest events first and can load older events. Use **Refresh timeline** to read newly completed records while keeping the selected session, filters, and loaded range. The timeline includes completed items, raw message and tool records, and interrupted turns when present. Matching raw and completed messages are combined, while tool calls and results retain their separate records. A nonzero exit code or recorded failed status is shown as a failure; missing status is not treated as success.
- Session records are read in bounded pages. An unfinished final line is left for a later refresh. Records up to 4 MiB can be read across pages. Larger or malformed lines are reported and skipped. Long fields show an initial excerpt and can be expanded in chunks.
- Runtime logs require `sqlite3` on the worker's PATH and a compatible `logs_2.sqlite` schema. Only entries whose `thread_id` exactly matches the selected session ID are shown. Entries without an ID cannot be attributed to a session. Results are loaded in pages.
- Codex's on-disk formats can change. An unsupported or missing record may not be displayed. A remote host's sessions require the plugin worker to run on a machine that can read them.

## Develop

```sh
node --test src/reader.test.mjs
orca plugin validate . --json
orca plugin test . --json
orca plugin check . --json
orca plugin inspect . --json
```

The plugin uses Node built-ins and the system `sqlite3` executable. No package installation or build step is required. Development loading through `orca plugin dev load . --json` asks for approval before the worker runs.
