# Local verification

The desktop check used Orca 1.4.280 on macOS and the local development plugin after its access was approved. The plugin opened in the right sidebar and listed local Codex sessions. A session was opened to verify the timeline, failure filter, tool input and error result, and runtime log entries matching that session ID. Raw and completed copies of the same message were combined, and environment instructions were identified separately from user messages.

The panel's HTML, CSS and JavaScript were also exercised with fictional data in Orca's embedded browser. The list, detail, failure filter, field expansion, runtime log filter and return focus were checked. At 270 px the page had no horizontal overflow. Light and dark previews were inspected. Codex App's in-app Browser could not create a tab because its browser access host was unavailable, so the Orca embedded browser was used for this web preview. Actual session content was not saved in the published repository or screenshots.

The reader tests cover paging across UTF-8 and blank lines, unfinished writes, replacement by a different session, SQLite matching and pagination, invalid inputs, instruction titles, duplicate messages, long field expansion, and records above the page size and safety limit. Run `node --test src/reader.test.mjs`, `orca plugin validate . --json`, `orca plugin test . --json` and `orca plugin check . --json` to repeat the checks.

This check covers local macOS, the installed Orca version, and the Codex recording formats encountered here. Other operating systems, remote workers and historical or future Codex formats require their own verification. The runtime log view depends on the system `sqlite3` command and a compatible database schema.
