---
name: leafy
description: Use when the user wants to work on a document (a small markdown idea) together in a live editor instead of chat — "open this in leafy", "let's edit this together", "hand me the draft to edit", find or list documents, or when a draft is ready for the user's review and edits.
---

# leafy

Open a markdown document in leafy. The user edits in a browser. You edit the same `.md` on disk. Both sync live. After opening: stay responsive to their edits and comments.

`leafy` is on PATH via npm link. If missing: build and `npm link` the leafy repo.

Theme, fonts, and layout: see [reference/customization.md](reference/customization.md). Read it only if asked to restyle.

## Find a document

Use the CLI to locate files. The library defaults to the checkout’s `files/` directory and `LEAFY_FILES_DIR` can override it.

```
leafy list              # live documents: name<TAB>title[<TAB>open]
leafy list archive
leafy list trash
leafy path foo          # absolute path; does not create the file
```

Use the first field of `leafy list` as `<name>` in every other command. Read and edit the file at the path from `leafy path <name>`.

Bare names (`foo`) are documents. A path (starts with `.` or contains `/`) is a filesystem path. If the content only exists in chat, write it to `leafy path <name>` first, or `leafy <name>` to create and open. Homepage drag-and-drop sets the live list order; `leafy list` follows it. New documents appear at the top until they are placed.

The filename field in the editor is the document name (stem only; `.md` is shown). Renaming keeps the same doc and rewrites the file on disk. After a rename, use the new name with `leafy list` / `leafy path`. Do not keep calling the old stem.

## Your name

Comments show a byline name, not "user" / "agent". Set yours before the first comment or reply in a session:

```
leafy identity                 # list: type<TAB>name
leafy identity agent <agent-name>
```

Use the name you go by in this session. Do not impersonate the user. Many agent names can exist; the last saved agent is the default for `leafy comment` and `leafy reply`. `--name` on a comment or reply uses that name once and saves it as an agent identity.

One user name (replaced when set again): `leafy identity user <user-name>`. That is their byline, not yours. If no identity is set, comments fall back to `user` or `agent`.

## Workflow

1. Find the document (`leafy list` / `leafy path`).
2. Run `leafy <name-or-path>`. It prints URLs. Tell the user it's open.
3. Set `leafy identity agent <name>` if you have not already in this environment.
4. **Only if the user asks for live collaboration** ("watch this", "I'll edit now", pair-editing in real time): start the watch loop as a BACKGROUND task — `leafy wait <name-or-path>`, with the harness timeout longer than `--timeout`. Otherwise skip the watch entirely: hand the user the link and let them edit at their own pace; they will say when they've taken a pass.
5. If watching: on wake, read the output and act:
   - Edit summaries: context only. Act only if the edit asks for something.
   - Comments: do what the comment asks (edit the file), then
     `leafy reply <name> <id> <text>` and `leafy resolve <name> <id>`.
6. Re-arm using the printed `leafy wait <file> --since N` line, again in the background. Keep looping until the user says stop or the session ends.

## Rules

- Edit the document by editing the file. Changes appear in their editor live, highlighted.
- Prefer tiny edits: a few lines at most, using short lines. Preserve the writer's shape and leave room around the idea; do not silently rewrite, reorganize, or polish a document because a larger edit would be easier.
- Not sure about a change, or have a question or suggestion? Do not edit. Leave a comment:
  `leafy comment <name> [--on "exact quote"] <text>`
  (omit `--on` for a whole-doc note). Their reply in the UI wakes your wait loop.
- Edit directly only when the change was asked for or is safe to assume.
- Your own file writes emit no events, so you will not wake yourself.
- Reply before resolving. Resolve only after the work is done.
- Exit code 2 means timeout with no activity: re-arm silently, do not message the user. (Only relevant while a watch loop is armed — see step 4.)
- `leafy comments <name>` lists open comment ids if you lose track.
- Their lock (view only) only blocks typing in the browser. You can still edit the file.

## Commands

```
leafy                         # homepage
leafy <name-or-path>          # open (creates a live document if the name is new)
leafy list [archive|trash]
leafy path <name-or-path>
leafy wait <name> [--timeout <sec>] [--since <seq>]
leafy comment <name> [--on "quote"] [--name <agent>] <text>
leafy comments <name>
leafy reply <name> <id> [--name <agent>] <text>
leafy resolve <name> <id>
leafy identity [user|agent] <name>
leafy archive|unarchive|delete|restore <name>
leafy empty-trash
```

Prefer `delete` (trash) over `empty-trash`. Do not empty trash unless the user asks.

See [Customization](reference/customization.md) for local theme settings.
