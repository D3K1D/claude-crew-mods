# Changelog

Newest first. Claude Crew is the `crew-map` plugin and Codex Bridge is the `codex-bridge` plugin.

## Claude Crew 1.15.0 (2026-12-21)

- **Other projects.** One fold at the bottom of the crew, above Touched, lists the other projects where a Crew chat is live and at least one chat is working, waiting or needs you; a project with none isn't listed. Inside, a sub-fold per project shows only those chats, each with the same card as this crew's (sprite, bubble, steps, context, cache, Details, helpers and nested chats under it), outlined in the project's colour with a light tint. Each project keeps its colour (from its root), from a set apart from the Claudes'. Projects that need you come first, then working, then the newest. **Open this project ↗** opens its top chat beside this one in the desktop app (the app may ask first); where that can't be done, that chat's own Crew page if it is running. Folds are remembered per browser. Read from the chats' shared files at the page's usual rate, only while the website is open.
- **Instructions check** (Settings, off by default). With your name typed in, Crew adds one marked line to the project's CLAUDE.md asking Claude to say your name in every reply (it makes the file when there is none). Turning it off removes only that line; a new name changes it. Crew writes the file only then. When a reply to you (main or nested chat) lacks the name, the card shows an amber ⚑: "Instructions may be stale", then "Reminded" or "Compacted". Once the chat is idle Crew sends it "Please follow CLAUDE.md."; it compacts first when the context is over half full or the reply before missed too. The flag clears on the next reply with the name, and the log keeps its lines: "⚑ Instructions may be stale", "↻ Reminded", "⋯ Compacted" ("⋯ Compacted: chat half full" when that was why). Only replies to your own prompts (and to its reminder) are checked, never a background task reporting in. Never a loop: one action per missed turn, none for a tools-only turn, and after two since you last wrote, only the flag.
- **View CLAUDE.md** (Settings): a read-only tab with the project's CLAUDE.md, line numbers and Crew's line marked, or a note when there is none.
- **Disk watch** (Settings, off by default). A fold above Touched with the drive's read and write speed every 5 minutes (and when the fold opens), an hour of bars, the processes Claude started that wrote the most, health, wear and total written once a day, and a short log. Heavy writing is 100 MB/s or more averaged over 5 minutes, in amber. One sampler serves the whole computer, shared through a file in ~/.claude/crew-map with a lock file only one chat can make; each sample is one short command (nothing keeps running), and nothing runs while it is off. Windows reads performance counters and, for health, Get-StorageReliabilityCounter (which may need admin: then it says so). macOS and Linux read their disk counters (ioreg, /proc/diskstats), and smartctl for health only if it is installed. Nothing gets installed.
- **Opus 5.6 and Sonnet 5.6.** Estimated costs use the current list prices for every model by family and version (Opus 5.6 and 5.5 cost less than the older Opus; Haiku 5.5 has its own, with its higher tier for a context over 100k), and a newer version of a family is priced as its newest. Context bars use each model's own window: 1M for Fable 5, Opus and Sonnet 4.6, Haiku 5.5 and later, so a Haiku or Sonnet helper's bar is no longer five times too full. After /model, the old model's measured window is dropped until the new one is measured. The compaction tick shows only once its point is read for the new window (no brief "compacts at 100%" or "at 16%"), and dated ids name the model right (claude-sonnet-4-20250514 is Sonnet 4, claude-3-5-sonnet is Sonnet 3.5).
- Chats are listed most recently active first: nested chats (each level, a chat as recent as the newest chat under it), this project's other chats, and other projects (by their newest chat). Needing you stays first; chats at work are ordered by when their turn began, so they don't swap places on a refresh. Each chat's file now records when its turn began and when it was last active.
- Other projects: a chat is listed under the project of the chat that started it (its topmost starter), so a nested chat started in a subfolder or another folder is no longer a project of its own; seen from that nested chat, its starter's project lists with its own chats. Chats are named by their title in the app's list (the list leaves out the chat that reads it, so a chat's file never had it), else the title its starter recorded, else its folder; what it was last asked only as a last resort.
- Older chats: a chat not called to (no turn or message) for 24 hours goes in the "N older chats" fold, instead of after an hour; one that is called to leaves it at once. Every chat called to in the last day shows (the 6-chat limit on this project's idle chats now counts only older ones).
- Disk watch, live: while its fold is open in a page that is showing, every 2.5 s each drive's busy % (100 − idle time) and MB/s, and Claude's total read and write with the programs behind it (by name only, each with its chat where that chat runs Crew). claude.exe's own counters are left out (mostly pipes), and Claude's total and its programs are never above what the drives did; a reused pid or a counter gone back counts nothing. One reader for the machine (a lock shared by chats): on Windows one PowerShell, its process list from one native query (WMI where Add-Type can't run), about 1.6% of one core and 100 MB on the test PC; it ends within 10 s of the last page looking, the setting off, or its Claude gone. The 5-minute writers keep no command line any more and are capped at what the drives wrote.
- Lists hold still: another project keeps its place while a chat of it is at work (new activity, needing you, or working ↔ waiting move nothing; a new project joins at the end) and keeps its colour while listed. With none at work for a minute it is "Finished" (how long ago), below the active ones, its chats as idle rows with Details, for 10 minutes after its last chat went quiet, then it leaves; at work again, it joins the end. Its fold closes when it finishes unless opened here. This project's own chats at work hold their places too (needing you still on top; one called joins at the top). The same in every page of a Crew.
- Disk watch, every drive: each drive's speeds (Windows: one perf counter row per disk; Linux: each whole disk; macOS: each physical drive), keyed by a hash of its serial number, following drives plugged in and pulled out. The first speeds come within seconds of turning it on (two readings a second apart). Health without admin: on Windows the NVMe health log through a query-only handle (wear, written, temperature, spare, hours) and Windows' own status for SATA and USB drives (Healthy, Warning, Failing); macOS diskutil's SMART status; a spun-down hard or USB drive is not woken. Heavy writing is judged per drive and the log line names it. A new shared file, disk2.json (the first build's disk.json is read once for its log; its health is read again at once).

## Claude Crew 1.14.1 (2026-12-17)

- **Node is found, or /crew says why.** Claude Crew looks for Node beyond the PATH: the installer's folders, Homebrew, scoop, Chocolatey, and version managers (nvm, fnm, Volta, asdf, mise, nodenv). It needs Node 18 or later. Without one, `/crew` and the pane say so, "none was found" or the version this computer has, with the one step: install Node from nodejs.org, then type /crew again (it looks again each time). A website that crashes says "couldn't start" and to type /crew again. The text pane works meanwhile. (The Claude app ships no Node a mod can use.)
- **/crew in a terminal** (or VS Code) opens Claude Crew's own pane and gives the website's address. It no longer asks Claude to open a browser pane that isn't there, so it costs no turn. The desktop app works as before.
- **README:** install from the desktop app first (**+** → **Plugins** → **Add marketplace**), the terminal command second; Claude Code 2.1.286 or later (2.1.287 in a terminal), Git and Node 18+ up front; a new chat or `/reload-plugins` is enough after installing, and the install scripts say so too. `CLAUDE_CODE_ENABLE_FUNCTION_HOOKS` is gone: Claude Code no longer reads it, and the install scripts stop setting it.

## Claude Crew 1.14.0 (2026-12-16)

- **Settings, redesigned.** Each setting is a row with its label and a one-line hint under it, its control at the right, and a thin line between rows. On/off settings are switches (Test pop-ups, GitHub info, and Files outside project as Show/Hide). The theme is a radio list. Open files in and Save log are lists. Budget is a "$" box with Set and Clear. ▶ Try demo is a button that reads "Demo running" in green while the pretend session plays, and the version is plain text. Every setting does what it did. The pane's own Settings keeps its text form with the same short words. Hints run under the whole row; an empty budget box says "none".
- **Many chats fold away.** An idle nested chat is one line, like an idle project chat ("last active 25m ago"). Chats idle for more than an hour fold into one dashed "N older chats" row per group (the chat that started them, or the project). A click opens the fold, and the page remembers that per browser. Anything working, waiting, needing you, or active in the last hour always shows, and so does an older chat with one of those under it.
- **Touched:** a file alone in its row and too long for it ends in … (its whole path on hover) instead of running off the edge.
- **Keyboard and screen readers.** A change in Settings or on a fold row keeps the focus on that control, and the lists apply each choice without losing the focus. The theme radios are one tab stop, and the arrow keys move the choice. Each hint is linked to its controls (aria-describedby). The lists and the budget box have a proper focus ring, and Clear looks like a button.
- **Budget:** Set takes only an amount over $0. Anything else keeps the budget and says "Enter an amount over $0"; Clear removes it.
- **The demo is marked and can stop.** Its pretend Claudes and files carry a "demo" tag, and its files sit in demo/ folders. It stays out of the header counts, file totals and problems. "■ Stop demo" ends it at once.
- **Folds and idle rows:** inside an opened fold, a chat's own chats sit one step in under it. An idle nested row shows where it works, with its time once at the right.
- **Touched:** a file's tooltip gives its whole path, the counts after a cut name keep a gap, and the rows end where the cards end.
- **Fix: new nested chats never showed.** Since Claude Code 2.1.341 the app's chat list rows are bigger. Past about 90 chats, a read went over the 50 KB tool-result limit and came back only as a note naming a saved file. The list then stayed stale ("as of"), and a file was written every 15 seconds. Crew now reads two small lists: this chat's family for its nested chats, and the newest 40 for the project's chats. It reads a saved file when one is named, takes who started a chat from nestedUnder when startedBy is missing, and reads the list again 1.5, 6 and 15 seconds after a chat is started.

## Claude Crew 1.13.1 (2026-12-02)

- **Secrets masked on screen too.** The log, opened lines, Asked and Messages draw a likely secret (the same kinds Copy, Download and Save hide) as **••••••** with a dotted underline. A click (or Enter) shows it for a few seconds, then it is masked again. Cards, tooltips and the rest show the dots only. The value stays out of the page until you click it, and search matches only what is shown, never a secret's value.
- **Finished helpers stay in Details.** A done helper still leaves the cards after a short while, but Details › Helpers keeps listing it as done, with its result and time, and its row still opens its Details.
- **Refresh now says what it does.** The Git tab shows "· reading…" while git is read, then "· read just now" (and later "· read 3m ago"). A read that fails (git timed out, say) keeps what was known and says "· couldn't read · as of 13:09" in amber, and so does the repository card. Each press shows "reading…" at least a moment, even when the read fails at once.
- **Fixed (from the 1.13.0 QA pass).** The warm cache time rounds down, and the last minute reads "< 1 min" (the tooltip too). A nested or project chat not read yet says where to find it: under this chat, under its parent chat, or (a project chat) at the top of the sidebar. On a narrow page an idle chat's "last active 13m ago" keeps the time ("13m ago"). Messages shows how many there are when fewer than 10 ("Messages · 1"). Before any usage is known, cost and tokens read "—" rather than "≈ $0 · 0 tokens", with a tooltip saying nothing is measured yet. The last cache minute's tooltip reads "a message within the next minute". A nested chat's Details no longer repeat its title under its name. A cut log line no longer scrolls sideways when a masked value past its … takes the focus.

## Claude Crew 1.13.0 (2026-12-02)

- **Usage limits.** When Claude Code reports your plan's limits, a thin line under the header shows each one: 5-hour, week (and a gateway's spend limit), a bar, the percent and when it resets. They turn amber and bold from 80%, and red from 95%. On an API key there are none, and the line is gone.
- **Cache warm or cold.** A Claude whose turn is over, or that needs you, shows its prompt cache on line 2: **cache warm · 12 min**, counting down, or **cache cold · next ≈ $1.80**, an estimate of what the next message costs to read its context again. The warm time and the TTL (5 min or 1 h) are Claude Code's own; on an older Claude Code that doesn't report them, Crew guesses from the last request and marks the time ≈. Nested and project chats show theirs too; helpers don't.
- **Measured and estimated.** Figures Crew works out rather than reads from Claude Code are marked "≈" with a dotted underline, and a tooltip says what they are based on: costs from list prices (the header when Claude Code gives no total, cards, Details, the last task's card), the next message's cost, and budget alerts. Claude Code's own figures stay plain.
- **Context against the auto-compact point.** The context bars (cards and Details) have a tick where auto-compaction runs, as Claude Code sets it. The fill turns amber from 60% of that point and red from 85%. Details says "· compacts at 80%". With auto-compact off there is no tick, and the tooltip says so.
- **Secrets kept out of what leaves Crew.** Copy, Download and Save mask likely secrets as [hidden]: known key and token prefixes (sk-, ghp_, xoxb-, AKIA, AIza, npm_, glpat-…), JWTs, Bearer and Basic credentials, private key blocks, passwords in URLs, and values given to names like API_KEY, TOKEN, SECRET or PASSWORD. The export says how many ("2 secrets hidden"). The same goes for what the summary sends Haiku and for the last task's Copy. /crew-review's chat reads the logs itself, so its brief tells it never to quote a secret. The log on your computer keeps everything as it was.
- **Fixed (from the 1.12.0 QA pass).** An opened card shows below it only the words that were cut, once: a card without steps no longer repeats "N actions so far", its timer or its gist. Words cut to a few letters ("Working in i…") go whole until the card is opened. The "copy the log below" box sits on top, wraps its words on a narrow page, keeps close in reach and closes with Esc. A long nested-chat title or helper name is cut with … (the whole on hover), so the card keeps its status and time. The log's bar no longer runs off the page with a filter on or after "saved 15:55": the Who list is capped, and the bar takes its shorter words when full. Details' steps end in … with the whole step on hover, and Details › Helpers names use the room the row has. "No failures from …" is one line, cut with … (all of it on hover). Settings › Theme marks the choice at once. Dragging the split or a column bar no longer selects words on the page. Load older says how many it loads ("Load 37 older"), and the line count takes in the lines still saved, so a reload doesn't lower it.

## Claude Crew 1.12.0 (2026-11-30)

- **Details: Asked and Messages.** What a Claude was asked is a fold: closed, its first line; open, the whole text with its lines kept, nothing cut. This browser remembers it open for that Claude. **Messages**, before the Log: its last 10 replies, oldest at the top, each with its time. A long one shows 3 lines and **show all**; opened, its paragraphs, lists and code boxes, and **show less**. Nested and project chats publish their replies in their chat file, so theirs show too.
- **Cards that open.** A card whose words are cut shows "›" after them; a click opens it, and the whole object and step show under its lines (a click folds it again; Details still opens Details). Several can be open, and they stay open while the page is.

## Claude Crew 1.11.0 (2026-11-30)

- **The repository card.** The git line is now a card of its own at the top of the crew, above anything that needs you: the repository (owner/name, a fork badge when it is one), the branch, commits ahead and behind, then the changes as chips (changed, staged, new, or clean; conflicts in red), the pull request and CI as badges, and **Details**, which opens the Git tab (named for the repository) and reads **Hide** while it is open. With no remote, gh signed out or GitHub out of reach, it says so; outside a git repository it is one faint line.
- **One crew list.** The "This project" heading and its fold are gone: the project's other chats follow this chat's crew as ordinary cards, and an idle one is a compact row. Every chat's card shows its bubble after its sprite. A done helper and an idle chat are compact outlined rows.
- The header's working, waiting and done counts now include the project's other chats; the cost is still this chat's and its nested chats'. Their lines still join the log only through the Who filter.

## Claude Crew 1.10.0 (2026-11-27)

- **Git and GitHub.** "This project" starts with a git line: the branch, then only what applies: clean or what changed, conflicts, ahead and behind, the pull request and its review, and CI. **Git** opens a Git tab with the branch, the changed files (each opens its diff), the last commits, the version, the remote and GitHub (pull request, CI run and release, each opening in your browser).
- GitHub comes through the `gh` CLI, only when it is installed and signed in; a Settings switch turns it off. Git is read after each turn, edits and git commands (at most every 30 seconds), GitHub at most every 5 minutes and right after a commit or push, all in the background. The project's chats share what one of them read.
- Fixed: a log with no lines yet left the whole viewer blank.

## Claude Crew 1.9.1 (2026-11-27)

- A Claude's Details end with its **Log**, drawn like the Activity log: oldest at the top, newest at the bottom, each line opens to what happened, and it follows new lines once you scroll to the bottom. **Load 200 older** brings back more of that Claude's lines.

## Claude Crew 1.9.0 · Codex Bridge 1.2.5 (2026-11-27)

- A cleanup release; nothing you see changes. The code the old picture pane left behind is gone: the map, its layout and import scanning, the replay, and a hook that ran on every tool call. That's about 900 lines, and Claude Crew no longer reads every code file Claude opens.
- The hooks module is split into files by job: the record (`track.ts`), the view (`model.ts`), the website and journal (`web.ts`), the pretend session (`demo.ts`), and the hooks with the text pane (`register.tsx`).
- Background work that fails is noted once and never left unhandled. A press that fails no longer stops the website.
- The website's server checks its token and key in constant time.
- Shorter READMEs, with one install command: `claude plugin install crew-map --marketplace D3K1D/claude-crew-mods`.
- Codex Bridge: README and description only.

## Claude Crew 1.8.9 (2026-11-20)

- `/crew-review` starts a nested **Crew Review** chat that summarises recent changes from Claude Crew's logs and git: since the chat began, a span (`2h`, `3d`), a date, or a git ref.
- Each chat records its project, so a review reads only that project's chats.
- **This project**: the other chats in the same repository or folder, under their own heading.

## Claude Crew 1.8.8 (2026-11-18)

- Each Claude keeps its own colour for the whole chat. Its card shows a context bar, and Details lists its helpers, nested chats and steps.
- Waiting on helpers or nested chats has its own colour (indigo). A card waiting after its turn says for how long.
- The app's wrap-up checks off the whole task list.
- Test toasts are a setting, off by default.

## Claude Crew 1.8.0–1.8.7 (2026-11-17)

- Open any action in the log to see what happened: an edit's diff, a command's output and exit, a failed call's error.
- Log filters by Claude, chat and kind, columns you can resize, and the chat's whole history (its newest 5,000 lines) with Load older.
- Nested chats read like helper Claudes: their cards, steps, files and log lines.
- Touched comes back after a restart and shows nested chats' files.
- Lighter on disk, memory and model use, and a safer local server.

## Claude Crew 1.7.0–1.7.8 (2026-11-14 to 2026-11-17)

- Each chat's crew is a website, opened beside the chat with `/crew`. It comes back at the same address after Claude reopens, and stops by itself when the chat ends.
- The desktop pane points at the website, and is a full text view in a terminal or without Node.
- Save the log into the project with a summary by Claude Haiku. MCP tools show in the log, and lines open with a click.

## Claude Crew 1.6.5 (2026-11-13)

- The last version drawn as a pane of pictures.
