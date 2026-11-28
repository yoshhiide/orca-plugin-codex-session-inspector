# Gallery verification for v0.1.2

The cover and three screenshots show the production panel with a fictional session and fictional runtime log entries. The surrounding workspace and conversation are a demonstration shell. No real session history is included.

The capture page loaded the release candidate's unchanged panel HTML, JavaScript, and CSS and supplied a local fixture for the Orca bridge. Orca's embedded Browser was used for the captures after Codex in-app Browser could not connect (`The browser access host is unavailable`). The 1600 × 1000 captures show the session list, timeline, expanded command failure, and runtime logs. Navigation and expansion used the panel's normal click handlers.

The cover and screenshots are referenced by the manifest with descriptive alternative text. Each image is 1600 × 1000 and under 150 KiB. Eight reader tests and Orca plugin validate, test, and check passed. The plugin's native sidebar behavior was verified separately in the v0.1.1 release verification; this release changes gallery metadata and images only.
