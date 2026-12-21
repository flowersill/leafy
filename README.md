# leafy

Leafy is a local Markdown editor for writing alongside an agent. You edit in
your browser; the agent edits the same `.md` file on disk. Changes sync in
both directions, so the file remains yours to use with other tools.

## Get started

You'll need [Node.js 20 or later](https://nodejs.org/).

```bash
git clone https://github.com/flowersill/leafy.git
cd leafy
npm install
npm run build
npm link
```

Open the library or a document:

```bash
leafy                 # open the library
leafy ideas           # open or create files/ideas.md
leafy ./notes.md      # open a Markdown file at a path
```

The CLI starts the local server if needed and opens the page in your browser.

## Writing and organizing

- Edit Markdown with formatting controls, lists, links, and tables. Changes
  from an external editor or agent appear in the document.
- Select text to add a comment; replies and resolution let you discuss a
  specific passage with an agent.
- Drag the six-dot handles to reorder folders and documents in the library.
  With a handle focused, press **Space** to pick up, **↑** or **↓** to move,
  then **Space** to drop or **Esc** to cancel. Leafy saves your order, and
  your browser remembers which folders you collapsed.
- Drag documents between folders, add tags, and move documents to Archive or
  Trash. Trash can be restored or emptied.
- Use the menu's **Settings** to choose a small font, lowercase menus,
  monospace menus, or monospace text; hide the synced status or appearance
  button; or start with editor tools collapsed. These preferences are saved
  in your browser. The appearance button switches between light and dark.
- Hold **Ctrl** (or **⌘** on macOS) and click a link to open it in a new tab.
  The same shortcut opens a document from the library in a new tab.

## Working with an agent

An agent can edit the Markdown file directly and use the CLI to find documents,
leave comments, and wait for activity:

```bash
leafy list
leafy path ideas
leafy identity agent reviewer
leafy comment ideas --on "exact text from the document" "Could we clarify this?"
leafy comments ideas
leafy reply ideas <comment-id> "Updated."
leafy resolve ideas <comment-id>
leafy wait ideas
```

`leafy list` prints a selector in its first column. Use that selector with
other commands: it may be an absolute path when a document is in a folder or
multiple documents share a name. `leafy wait` waits for human edits or comments;
it accepts `--timeout <seconds>` and `--since <sequence>`.

See the [leafy agent skill](skills/leafy/SKILL.md) for the collaboration
workflow and the [CLI and storage notes](docs/leafy.md) for more commands.

## Storage and configuration

By default, Markdown files live in `files/` in the checkout, and history,
comments, and other app state live in `.leafy/`. Both directories are
gitignored and resolve relative to the package, not the current directory.

| Variable | Purpose |
| --- | --- |
| `LEAFY_FILES_DIR` | Set the Markdown library directory. |
| `LEAFY_STATE_DIR` | Set the app state directory. |
| `LEAFY_PORT` | Set the server port (default: `4300`). |

To run the server in the foreground, use `leafy --serve --port 4300`.

**Network access:** the server listens on all network interfaces and has no
login. Run it only on a trusted network or otherwise restrict access to its
port.

For theme customization, see the
[theme reference](skills/leafy/reference/customization.md).

## Development

```bash
npm run typecheck
npm run lint
npm test
npm run build
npm run e2e
```

## Bundled fonts

The bundled fonts use the SIL Open Font License 1.1:

- Public Sans v2.001 ([upstream release](https://github.com/uswds/public-sans/releases/tag/v2.001), [license](public/fonts/PublicSans-OFL.txt))
- Lilex ([license](public/fonts/Lilex-OFL.txt))
