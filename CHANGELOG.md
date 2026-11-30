# Changelog

Newest first. Claude Crew is the `crew-map` plugin and Codex Bridge is the `codex-bridge` plugin.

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
