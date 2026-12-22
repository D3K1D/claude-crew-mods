# Claude Crew (plugin `crew-map`)

<p align="center">
  <a href="https://github.com/D3K1D/claude-crew-mods/releases"><img alt="Latest release" src="https://img.shields.io/github/v/release/D3K1D/claude-crew-mods?label=release"></a>
  <a href="../LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-blue"></a>
  <a href="https://nodejs.org"><img alt="Node.js 18 or later" src="https://img.shields.io/badge/node-%E2%89%A518-339933?logo=nodedotjs&logoColor=white"></a>
  <a href="https://claude.com/claude-code"><img alt="Claude Code 2.1.286 or later" src="https://img.shields.io/badge/Claude%20Code-%E2%89%A52.1.286-D97757"></a>
</p>

A live website of what Claude, its helpers and the chats it started are doing: see the work instead of scrolling through a transcript.

```
claude plugin install crew-map --marketplace D3K1D/claude-crew-mods
```

It needs Claude Code 2.1.286 or later (2.1.287 in a terminal), Git to install, and Node.js 18 or later for its website. In the desktop app you can also install it from **+** → **Plugins** → **Add marketplace** (`D3K1D/claude-crew-mods`). Then start a new chat, or type `/reload-plugins`. The repository's [README](../README.md) covers the install script, updating, uninstalling, privacy and troubleshooting.

![Claude Crew in a busy session: one Claude needing you pinned in amber, helpers and a nested chat under who started them, tests running, files touched by folder, and the log with an edit opened to its diff](../docs/crew-hero.png)

## Opening it

Type `/crew` in a chat. The chat's website starts (a small Node server on your computer; a chat that never opens it runs none) and Claude opens it in the browser pane beside the chat. If it doesn't open, click the address `/crew` shows. When you reopen Claude and go back to the chat, the website comes back at the same address, so the browser pane finds it again.

Claude Crew looks for Node 18 or later on your PATH and where installers and version managers put it. Without it (or with only an older one), `/crew` says so, with the one step that fixes it (install Node from nodejs.org, then type /crew again), and opens the mod's own pane instead, with the same view as text. In a terminal, or anywhere without a browser pane, `/crew` opens the mod's own pane, says where the website is, and asks Claude nothing.

## What it shows

**The header.** Counts by state (**⏸ 1 needs you**, **● 3 working**, **◌ 1 waiting**, **✓ 2 done**) and what the chat has cost, nested chats included (hover for each chat's share), against a budget if you set one. Under it, when Claude Code reports your plan's usage limits, a thin line with each one (5-hour, week): a bar, the percent and when it resets, amber from 80% and red from 95%.

**The Claudes.** A card per Claude. Line one: its name, what it is doing in plain words ("Writing code · fixture.js", "Running tests · 42s", "Waiting · for Scout"), a small bar for how full its context is, with a tick where auto-compaction runs (amber from 60% of that point, red from 85%; without one, from 60% and 85% of the window), and its time. Line two: a pip per step and "Step 2 of 4 · Wire the fixture" (or "4 actions so far"), its model, and **Details**. Each Claude has a colour of its own for the whole chat (the main one always clay), on its card, its log lines and the files it touched; the state words have theirs: green working, grey waiting or idle, amber needs you, dim done. Helpers sit indented under the Claude that started them. One that needs you is pinned on top in amber with its whole request. One that looks stuck says why, in amber (the same command failing three times, and the like). A card whose words are cut shows "›": a click opens it to show them all. A Claude whose turn is over, or that needs you, shows its prompt cache before Details: **cache warm · 12 min** (counting down), or **cache cold · next ≈ $1.80** (what the next message costs to read its context again).

**Git and GitHub.** A repository card sits at the top of the crew: the repository (owner/name, "fork" when it is one), the branch, commits ahead and behind, the changes as chips (changed, staged, new, or clean; conflicts in red), the pull request and CI as badges. Its **Details** opens the Git tab: the branch and its upstream, the changed files by state (each opens its diff), the last four commits, the latest tag and the project's version, the remote, and GitHub's pull request, CI run and release (each opens in your browser). GitHub comes from the `gh` CLI, only when it is installed and signed in; Settings can turn it off. Git is read after each turn, edits and git commands (at most every 30 seconds), GitHub at most every 5 minutes and right after a commit or push, in the background; the project's chats share what one of them read.

**The project's other chats.** The other chats working in the same project (the same git repository, its worktrees included, or folder) follow this chat's crew: a card for each one at work, waiting or needing you (not pinned; answer it in its own chat), and a compact row for each idle one (idle nested chats get the same row). Chats needing you are on top. Chats at work keep the place they took when they started: one that is called joins at the top of them, and another turn or a switch between working and waiting moves nothing (a pause of under a minute neither). Idle ones follow, by when they were last called to. On the website, chats not called to for 24 hours fold into one "N older chats" row per group (a chat that is called to leaves it at once), for this chat's nested chats and for the project's. It counts every one; opened, it shows the newest 30, and **Load 30 older** brings the rest. A click opens or closes it, and the browser remembers that. When rows come in above the card you are looking at (the list scrolled), that card stays where it is on the screen. Every chat's card shows its bubble. They count in the header's working, waiting and done, but not in its cost, Touched or Files; their lines join the log only when you pick "Whole project" or one of them in the log's Who filter.

**Other projects** (the website). A fold at the bottom of the crew lists the other projects where a chat is working, waiting or needs you, one sub-fold each in the project's own colour, with only those chats as cards. A project keeps its place while a chat of it is at work (a new one joins at the end). A chat of it that pauses between turns stays in it for that minute too, so a lead never drops out from above its own chats. With none at work for a minute it is **Finished**: calmer (a grey edge), how long ago at the right, below the others, its chats as idle rows saying when each was last active, for 10 minutes after its last chat went quiet; at work again, it joins the end. Chats are named and grouped from the app's chat list; what any Crew reads there is kept for the others, so where reading it would need an approval (auto mode, the terminal: Crew never asks), names and grouping still hold. **Open this project ↗** opens its top chat beside this one in the desktop app, or else that chat's own Crew page.

**Instructions check and Disk watch** (Settings, both off by default). The instructions check adds one marked line to the project's CLAUDE.md asking Claude to say your name in every reply. It flags (⚑) a reply to you without it, then reminds the chat once it is idle (or compacts it first when its context is over half full or it missed twice). **View CLAUDE.md** shows the file read-only. Disk watch shows every drive's read and write speed every 5 minutes (the first within seconds of turning it on), the processes Claude started that wrote the most (amber from 100 MB/s on a drive), and once a day each drive's health, without admin: on Windows an NVMe drive's own health log (wear, total written, temperature), else Windows' own status (Healthy, Warning, Failing); on macOS diskutil; on Linux smartctl if installed. A drive that is spun down is not woken for it. One sampler serves the whole computer. While its fold is open in a page that is showing, it also reads live, every 2.5 seconds: each drive's busy % (as Task Manager's active time) and speeds, and what the programs Claude started read and wrote, by program name only (never a command line), each with the chat that started it where that chat runs Crew. Windows counts a program's pipes and reads from memory as its I/O, so claude.exe itself is left out and Claude's total is never shown above what the drives did. A program that starts and ends between two live readings (2.5 seconds apart) can't be seen, so what it read and wrote is missing from Claude's total. One reader serves every page and chat; it stops within about 10 seconds of the last one closing, hiding or folding, when Disk watch is turned off, or when its Claude closes. Folded, it shows each drive's health and the last 5-minute reading; opened, a tab per drive (arrow keys move between them; the pick is remembered in the browser), the picked drive's live busy %, speeds, health and last hour, then Claude's programs and the last hour's log.

**Nested chats.** A chat Claude started from this one (and the chats that one started) shows like a helper: its card under its short name and colour, its own helpers under it, its steps, model and cost. One that needs you is pinned on top too, with "answer in that chat" (Claude Crew can't answer another chat's prompt). Its files join Touched and Files, and its lines join the log, marked with a chat bubble in its colour. Where reading the app's chat list needs an approval (auto mode, for example), nested cards update when Claude itself looks at the chats, and say **as of 13:09** until then.

![Claude Crew in the light theme at the narrow width, with a nested chat's card, files and log lines](../docs/crew-light-narrow.png)

**When it's done.** With nobody working, the last task's card shows how long it took, what changed, the tests, the cost and who worked on it.

**Touched.** The three folders worked in lately, their files as buttons: lines added and removed, a red **✕2** when a build or test named errors in it, a dot on the file a Claude is editing now, and a bubble on a file a nested chat touched. Click a file to open it: an edited file as a diff against your last commit, a broken one at its first error, pictures and documents in their own app, code in the editor you pick (VS Code, Cursor, or your system's default). Programs are shown in their folder, never run.

**The log** (the Activity tab). Every action, thought and message in time order, with who did it and how long each action took. Click a line to open it: a thought shows all Claude said; an action shows what came of it (an edit's lines taken out and put in, with **Open diff**; a command's last lines of output and how it ended; a failed call's error). Failed actions are marked red.

- **Filter** by who (a Claude, this chat only, or one nested chat) and by kind (edits, commands, failures, no thoughts).
- **Columns** (Time, Who, What, Took): drag the bars between their names to size them; double-click one to fit it.
- **Load 200 older** at the top goes back to the start of the chat (its newest 5,000 lines).
- **Copy**, **Download** and **Save** are at the right of the filter row.

![Claude Crew's log: a failed test run opened to its output and exit, an edit opened to its diff, with filters and resizable columns](../docs/crew-log.png)

**Other tabs.** **Files** lists every file touched, under its folder, with lines added and removed and who touched it. **⌕** searches files and the log. A Claude's **Details**: its model, cost, tokens and context (with where it compacts), what it was asked (a fold, the whole text when open), the helpers it started (and the main Claude's nested chats), each a row that opens its own Details, its steps, its **Messages** (its last 10 replies, oldest first; a long one opens to show all of it), and its **Log**: its own lines, oldest at the top as in Activity, opened with a click, following the newest once you scroll to the bottom, with Load older for the rest. **⚙ Settings**, one row each with a short hint: Theme (Auto, Light, Dark), Budget (type it, Set or Clear; a heads-up at 50%, 80% and 100%), Open files in, Files outside project (Show or Hide), Save log (Manual or After each task), Test pop-ups when a test run ends (off by default), GitHub info through gh (on when gh is signed in), ▶ Try demo for a pretend session (its Claudes and files tagged "demo", left out of the counts; ■ Stop demo ends it), and the version. On/off settings are switches; the pane's own Settings uses the same words as text.

**Light and dark, wide and narrow.** It follows the app's theme (Settings can override it) and fits the browser pane down to about 450 px wide.

## Reviewing the work (`/crew-review`)

`/crew-review` asks Claude to start a nested chat called **Crew Review** in the same project. That chat reads this chat's Claude Crew logs (and its nested chats', and the other project chats' when they relate) and the git history, then writes a summary under five headings: what changed, how, why, problems and fixes, and what is open. Then it asks what you want done with it: save it to `.claude/crew-logs/reviews/<date>-review.md`, turn it into release notes or a pull request description, or anything else you steer it to. It only reads until you ask for more.

Where it starts:

- `/crew-review`: since this chat began.
- `/crew-review 2h` (or `90m`, `3d`, `1w`): that far back.
- `/crew-review since 2026-11-18`: since a date.
- `/crew-review since v1.8.8`: since a git tag, branch or commit.

Unlike **Save**'s summary (written by Claude Haiku, the same shape every time), this is an ordinary chat on your usual model: you can ask it to dig into a part, change the emphasis, or write it for a different reader.

**Measured and estimated.** Figures read from Claude Code are plain: the chat's cost when Claude Code totals it (`/cost`), the context fill, the usage limits, and whether the prompt cache is warm, until when and at what TTL. Figures Crew works out are marked "≈" with a dotted underline, and a tooltip says what they are based on: each Claude's and helper's cost, the last task's cost and budget alerts (the tokens Claude Code reports, at Anthropic's API list prices), the header's total when Claude Code gives none, the next message's cost when the cache is cold, and the cache time on a Claude Code too old to report it (a guess from the last request: 1 h on a plan, 5 min on an API key). "Looks stuck" is inferred too: it says why.

## Saving the log

**Save** writes the log into the project as `.claude/crew-logs/<date>-<what you asked>-<chat>.md`, with a summary beside it (`.summary.md`) by Claude Haiku: the goal, what was done, how and why, problems and fixes, and what is left open. Saving again updates the summary with what is new. Copy, Download and Save mask likely secrets as [hidden] (API keys and tokens by their prefix, Bearer tokens, private keys, passwords in URLs, KEY/TOKEN/SECRET/PASSWORD values), and so does what the summary sends Haiku; the log says how many it hid. On screen the log, opened lines, Asked and Messages show the same kinds as ••••••; a click shows one for a few seconds. Settings → Save log can do it after each task. New chats in a project with saved summaries get one line telling Claude where they are.

## What it keeps

In `~/.claude/crew-map`, on your computer only:

- `journals/<session>/`: each chat's log, its newest 5,000 lines, including the last lines of command output and edits' changed lines (a command that printed a secret leaves it here; only what leaves this folder is masked); `touched.json`, what Touched showed, so it comes back after a restart; and `colors.json`, who has which colour.
- `chat-names.json`: what the Crews read in the app's chat list (each chat's title, who started it, its folder), for the Crews that can't read it; the 600 most recently seen chats.
- `disk-live.json`, `disk-live.lock` and `disk-live/`: the live readings, the lock of the chat reading them, and a file per chat whose page looks (only while one does).
- `disk2.json`: Disk watch's drives (each by a key made from its serial number; the number itself is not kept), their last hour of samples, the daily health checks and the log, shared by all chats (only while it is on), and `disk2.lock` while one chat samples. (`disk.json` is the first 1.15.0 build's, one drive: read once for its log.)
- `chats/<app id>.json`: a small file each chat writes about itself (its cards, steps and cost, its folder and its project's root) for the chat above it, the project's other chats and `/crew-review` to read. A review reads only the chats whose file names this project (archived ones included), never another project's.

Files nothing has written for 30 days are deleted, as are journals past the newest 300 (checked once a day, never one a chat still uses).

## How it works

The mod listens to Claude Code's events (tool calls and their results, replies, helpers starting, turns, usage) and keeps the crew's state. It works the view out and sends it to the chat's website as data; the page draws it and sends each press back. The website listens on `127.0.0.1` only, with a random token in its address; it refuses requests that name another host or come from another site, and the mod's own requests carry a second key the page never sees. It stops when the chat ends, when Claude closes, or when the mod has not been heard from for a minute (time the computer sleeps doesn't count).

Nested chats: each chat writes its file and journal, and the chat above reads them every few seconds, only when they changed.

---

Part of [claude-crew-mods](https://github.com/D3K1D/claude-crew-mods) by [D3K1D](https://github.com/D3K1D), made with Claude in Claude Code. MIT licensed.
