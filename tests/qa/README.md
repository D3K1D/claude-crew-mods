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
- `--idle`: like `--quiet`, then every Claude's turn ends (Scout, Helper, then Claude) with a reply
  and token usage: Messages, the cache chip and ≈ estimates show.
- `--cache-for <s>`: the prompt cache stays warm this many seconds after the cast, then goes cold
  (default 90). Use about 75 to watch warm turn cold within a minute or two.
- `--git-fail 3,4`: those git status reads fail (as a timeout does), for the Git tab's "couldn't read"
  note; press Refresh now to step through the reads.
- `--new-chat <s>`: 15 s after the cast Claude starts a nested chat, which the app's list holds only
  `<s>` s later (the desktop app is slow to list a new one); add `--worktree` to put it in a git
  worktree of the project. Every chat list read is printed with its time (`chat list read T+…`), so
  the re-reads after a start can be timed.
- `--node <how>`: the Node the mod finds: `ok` (on the PATH, the default), `missing` (none anywhere),
  `old` (16 on the PATH only), `elsewhere` (none on the PATH; 16 and this one under nvm-windows) or `crash`
  (found, but the website dies at start). Each `node -v` the mod tries is printed. Without a website the
  harness prints `/crew`'s reply and the pane as text (desktop and terminal), runs `/crew` once more, and ends.
- `--surface <s>`: where `/crew` runs: `desktop` (the default), `terminal`, `vscode`, or `none` (an app that
  can't say). `/crew`'s reply, `pane opened` and `prompt sent (a turn)` are printed.
- `--old-engine`: the engine reports no prompt cache, so Crew guesses it ("Guessed from its last
  request" in the chip's tooltip).
- `--others`: other projects' chats at work (billing-service: one waiting, a helper that needs you, a
  nested chat; docs-site: one running with a helper; old-tool: idle, so not listed). "Open this
  project ↗" tries `open_session_in`, which fails here (prints `open_session_in … → error`), so the
  toast shows; `--open-ok` makes it succeed (no toast).
- `--name <n>`: the instructions check on for this project with that name, and a CLAUDE.md holding
  its marked line; `--no-md`: no CLAUDE.md yet.
- `--disk heavy|ok|admin|first`: Disk watch on, with an hour of samples already in the shared file
  (none with `first`); the pretend drive writes 340 MB/s (`heavy`) or 18 MB/s, its health needs admin
  with `admin`. Each read prints `disk read <time>: speeds|health` (none while Disk watch is off).
- Disk watch's drives: `--disk one` (1 drive), the default 3 (C:, D:, E:), `--disk nine` (9: C: F: as one drive,
  one with no letter, H: Warning), `--disk warn` (D: Warning, E: Failing), `--disk heavy` (D: writes 340 MB/s).
- `--live busy|quiet|first|na`: Disk watch's live readings while its fold is open. `busy` (the default):
  Robocopy ×4 from the nested chat docs-build, node ×2 and git from this Claude, python from peer-chat;
  `quiet`: nothing reads or writes (0s, no program rows); `first`: the first reading comes 8 s late
  (the ○ first seconds, then ◷ "Last 5 minutes" after 10 s, then live); `na`: the live reader fails
  (◷, the last 5-minute numbers in grey, no Busy). Pull and plug a drive with `--cmd`: `pull E:`,
  `plug E:` (a picked drive pulled out falls back to the system drive).
  `--live real` (Windows): the mod's own PowerShell reader on this computer's drives (its lock a real file in
  `%TEMP%\crew-qa`), to measure its CPU and memory and see it end when the fold closes or the harness stops.
- `--os linux|linux-root|mac`: the chat runs on Linux (smartctl not installed), Linux with smartctl
  that needs root, or macOS (no writers). A program that is not installed rejects, as in the engine.
- `--cmd`: plays turns from `%TEMP%\crew-qa\cmd.txt`, one command a line, appended while it runs
  (for the instructions check; use with `--idle`):
  - `say <reply>`: the person writes, Claude's turn ends with `<reply>` (`say -`: tools only);
  - `then <reply>`: how Claude answers Crew's reminders from now on (default `Done.`, no name; `-`:
    tools only);
  - `notice <reply>`: a background task reports in, Claude's turn ends with `<reply>`;
  - `ctx <tokens>`: the main Claude's context from the next turn (window 200000);
  - `nestflag missed|reminded|compacted|none`: the nested chat docs-build's card flag;
  - `md` prints CLAUDE.md; `nomd` deletes it.

  Every prompt a mod sends prints `prompt sent (a turn)`; Crew's reminder ("Please follow
  CLAUDE.md.") is answered as `then` says and prints `reminder #n answered`. Toasts print `toast`.

The cast also has a pretend API key and a pretend GitHub token (both obviously fake) in a command
and a thought, to check "N secrets hidden" in Copy, Download and Save; a compaction (40 → 6
messages); usage limits (5-hour 37.5 %, week 91.2 %). A saved log is copied to
`%TEMP%\crew-qa\saved` so its text can be read, and each git status read prints
`git status read #n at <time>` (to check Refresh now).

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

Not covered by the harness yet (so not tested): nested chats' own log lines (their journals), real
cost figures for the main chat ("this chat $0" is the harness, not a bug), Codex runs, a helper whose
Details have steps (Probe's are nearly empty because its chat file has none).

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

Download: the pane has no save dialog. To read what Download gives, override
`HTMLAnchorElement.prototype.click` and `URL.createObjectURL` in the page first, so the file's name and
text are kept in the page instead of written to disk.

## 3. Quick checks in the page

Paste the whole of `tests/qa/page-checks.js` into the javascript tool after **every** page load (the
page's CSP blocks `eval`, so a copy kept in localStorage can't be run after a reload), then call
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
