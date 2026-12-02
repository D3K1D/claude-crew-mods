# Claude Crew QA: use the website like a person, before the user does

After each build the coder installs, a QA chat runs the mod for real on a busy pretend crew, walks the
website in the Claude desktop app's browser pane at two widths and both themes, runs quick checks in
the page, and reports what a person would notice. It never edits the mod, commits or pushes.

Everything here is pretend: the project is `C:/qa/adapter-demo`, the chats are `local_qa-…`, the
home folder is `C:/qa-home` (in memory). No real chat, file, name or cost goes into a report.

## 1. A busy crew

```powershell
node tests/qa/crew-live.mjs --mod "$env:USERPROFILE\.claude\mods\crew-map"
```

- `--mod <folder>`: which build to run. Default: the repository's `crew-map` (work in progress).
  Use the installed folder to test what the user has.
- `--no-git`: the project is not a repository (the repository card without git).
- `--quiet`: the cast, then nothing new (steady screenshots).

It builds that mod for Node (as `tests/run.mjs` does, the engine swapped for `tests/stub.mjs`), runs it
with real timers and its real website server, prints the page's address (also in
`%TEMP%\crew-qa\url.txt`), and plays:

- a long task, 4 steps (one very long), thoughts, edits, reads;
- helpers: Scout (Explore), Helper (general-purpose), one with a very long type name that **needs
  you** (a permission left open);
- a failed test run with output, a failed unknown command, a test run left running;
- nested chats: `docs-build` (with its own card file and a helper, Probe), a grandchild, one with a
  very long title; project chats: one at work, one idle;
- a repository with a long branch, ahead/behind, staged/changed/new files (or none, `--no-git`);
- then a new log line every 2 s and a test run every 20 s (every other one fails).

Run it in the background (Claude: `run_in_background`); stop it by stopping that task. Each run gets
a new port.

Not covered by the harness yet (so not tested): nested chats' own log lines (their journals),
Messages (replies at turn end), real cost figures ("this chat $0" is the harness, not a bug), Codex
runs, `--no-git` was not walked in the first run.

## 2. Walk it (browser pane)

Load the built-in-browser skill, `preview_start` with the address, then `resize_window` to **690** and
**450** px wide, theme light and dark (Settings ⚙ → Theme). At each:

- every card: hover, click to open and fold, Details, Hide;
- Details: Asked, Messages, Steps, Helpers, Nested chats, Log, Load older;
- repository card, Git tab, Refresh now;
- every tab; the log filters; open log lines (a failure, an edit); resize columns, double-click to fit;
  the drag line; scroll up, "latest";
- copy, download, save; every Settings choice;
- resize the window with things open; reload.

The page redraws every 800 ms while the crew is busy, so `ref_N` handles go stale fast: click by
coordinate from a fresh screenshot, or find the element again just before clicking.

## 3. Quick checks in the page

Paste `tests/qa/page-checks.js` into the javascript tool once per page load, then call
`window.__qa()` after each state you want checked. It reports:

- `overflowPage`: the page scrolls sideways;
- `spill`: something pokes past its card;
- `clipped`: text cut with no ellipsis (including a box hiding wider content);
- `twice`: the same line twice in one card or opened block;
- `faint`: text under 3:1 contrast.

Also read the console (`read_console_messages`, errors) after a reload.

## 4. Report

One entry per problem: where, steps, expected vs actual, screenshot, severity (high: wrong or
unusable; medium: visibly broken; low: polish), and whether it was **seen** (screenshot) or only
**measured** (JS). Write it to the shared notes as `qa-<version>.md` with screenshots in
`qa-<version>-shots/`, and send the coordinator a short summary.
