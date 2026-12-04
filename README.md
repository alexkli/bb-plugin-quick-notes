# Thread Notes (bb plugin)

Your own notes and todos beside each [bb](https://getbb.app) thread, in its
side panel. One **Notes** tab per thread, live markdown, and nothing else:
no header buttons, message or composer menu entries, floating windows or
app-wide shortcuts.

<img src="docs/screenshot-notes.png" width="720" alt="A bb thread with the Notes tab open in the side panel, showing a heading, a checklist with two items ticked, and a few lines of formatted text">

- **One note per thread**, always in the side panel's **Notes** tab.
- **Live markdown**: headings, bold, italic, strikethrough, lists, links,
  quotes, code and `- [ ]` checkboxes render as you type. Click a checkbox to
  tick it, and Enter continues a list or checklist.
- **Shortcuts**: ⌘⇧L turns lines into a checklist (or back), ⌘↩ ticks the
  checklist item under the cursor, ⌘B, ⌘I, ⌘⇧X and ⌘⇧K format bold, italic,
  strikethrough and links. The **?** in the panel header lists them all.
- **Saves on its own**, 500 ms after you stop typing and when the editor
  loses focus, and stays in sync across open bb windows.
- **Private**: notes stay in the plugin's storage on your bb server. Agents
  don't see them, and nothing leaves the machine.

<img src="docs/screenshot-shortcuts.png" width="720" alt="The Notes tab with its shortcuts card open, listing keyboard shortcuts and markdown syntax">

## Install

From bb's plugin store, or:

```sh
bb marketplace add git:https://github.com/alexkli/bb-plugins.git@main
bb plugin install thread-notes@alexkli
```

Needs bb 0.50 or later.

## Storage

Each thread's notes are one JSON row in the plugin's key-value storage
(`notes:<threadId>`), up to 200,000 characters. Clearing a note deletes its
row; deleting a thread deletes its notes, archiving keeps them.

## Develop

```sh
npm install
npm test             # checklist commands and the server's RPC
npm run typecheck
bb plugin install .  # once
bb plugin dev        # rebuild and reload on save
```

## Credits

The live-markdown editor in `lib/editor/` comes from
[bb-plugin-floating-notes](https://github.com/vburojevic/bb-plugin-floating-notes)
by Vedran Burojević (MIT).

## License

MIT
