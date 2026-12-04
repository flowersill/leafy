# leafy

A local markdown editor. You edit in the browser. The agent edits the same `.md` file on disk. Both stay in sync.

- **document:** one markdown file.
- **leafy:** the editor and local server.

Markdown files live in the checkout’s `files/` directory by default. Set
`LEAFY_FILES_DIR` to use another directory. App state lives in the
checkout’s gitignored `.leafy/` directory. Both defaults resolve relative to
the package. Set `LEAFY_STATE_DIR` to override the state directory.

```
leafy                 # start, open the homepage
leafy foo             # open or create files/foo.md
leafy ./notes.md      # open that path
leafy list            # live documents (name, title, open)
leafy list archive
leafy list trash
leafy path foo        # absolute path
leafy identity user reader
leafy identity agent reviewer
leafy wait foo
leafy comment foo [--on "quote"] [--name reviewer] text
leafy reply foo <id> text
leafy resolve foo <id>
```

Bare names resolve in the configured Markdown library. Arguments that start
with `.` or contain `/` are filesystem paths.

Listen on `0.0.0.0`, default port 4300 (`LEAFY_PORT`). Print localhost and hostname URLs. No login.
