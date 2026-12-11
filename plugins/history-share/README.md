# Share History for Mattermost

When you add someone to a group message, let them see the conversation so far — like Slack's
"Include conversation history?" choice.

![The dialog after adding someone to a group message](docs/images/dialog.png)

## Why

In Mattermost, **Add Members** on a group message doesn't add anyone: it starts a *new* group
message with everyone in it, and the person you added can't see anything that was said before.
(Channels are different: new channel members already see the whole history.)

## Features

- **Right after Add Members**, a dialog asks: **Include history** or **Keep it new**.
  - **Include history** turns the earlier group message into a private channel (Mattermost's own
    "Convert to Private Channel", so every message, file, reaction and thread is kept), adds the
    new people and opens it. You pick the channel's name; everyone's first names are suggested.
    The new, still-empty group message is hidden from your sidebar.
  - **Keep it new** leaves everything as it is, and the question isn't asked again for that group.
  - Closing the dialog (Escape, clicking outside) means "later".
- **For groups that already continued an earlier one** — including the ones made before the
  plugin was installed — a small bar in the group says who can't see the earlier conversation,
  with **Share history…** and **Dismiss**. Any member of both groups can use it.

  ![The bar in a group that continued an earlier conversation](docs/images/bar.png)

  It only appears when the earlier group was active within a day before the new one was made,
  so a small group that just happens to share people with a bigger one doesn't trigger it.

## Install

Requires Mattermost **10.11** or later. Tested on **11.7** and **12.1** with the same build.

1. Download `dev.patika.history-share-<version>.tar.gz` from the
   [latest history-share release](https://github.com/PatikaDev/mattermost-plugins/releases?q=history-share&expanded=true)
   (`SHA256SUMS` is attached for verification).
2. **System Console → Plugins → Plugin Management → Upload Plugin**, choose the file, then
   **Enable**. Plugin uploads must be allowed (`PluginSettings.EnableUploads`).

Or with `mmctl`:

```bash
mmctl plugin add dev.patika.history-share-<version>.tar.gz
mmctl plugin enable dev.patika.history-share
```

Users may need to reload the app (Ctrl/Cmd + R) once. There is nothing to configure.

### Good to know

- **It can't be undone**: Mattermost can turn a group message into a channel, but not back.
- Sharing needs the **Create Private Channels** permission (members have it by default), all
  members on the same team, and no guest accounts in the group — Mattermost's own rules for the
  conversion. When one isn't met, the dialog shows Mattermost's error and nothing changes.
- **One-to-one direct messages** can't be converted, so adding a third person to a DM gets no
  offer.
- The new group message keeps its own messages; if someone already wrote there, it stays in the
  sidebar next to the new channel.
- "Keep it new" and "Dismiss" are remembered per person, in your Mattermost preferences.
- Mobile apps don't run plugin code: the dialog and the bar appear in the web and desktop apps.

## How it works

The plugin has no server component. Mattermost doesn't record who added whom, so the web app
notices it: when you go from a group message straight into one created moments ago with the same
people plus someone new, that's an "Add Members". For the bar, it looks for your most recently
active earlier group whose people are all in the current one.

Sharing uses Mattermost's REST API as you: `POST /channels/{id}/convert_to_channel`, then
`POST /channels/{id}/members` for the new people.

## Privacy

Nothing leaves your Mattermost server and the plugin stores nothing beyond two preferences per
group (your choice, and hiding the empty group). It only acts on groups you're a member of, with
your own permissions.

## Development

Requirements: Node 24.21.0 (see `../../.node-version`), Go (see `go.mod`, used by the build tooling
only), Docker for the end-to-end tests.

```bash
cd webapp && npm ci
npm run lint && npm run check-types && npm test    # unit tests
cd .. && make dist                                 # → dist/dev.patika.history-share-<version>.tar.gz
```

End-to-end tests drive real Chrome against a throwaway Mattermost in Docker:

```bash
cd e2e && npm ci && npx playwright install chrome
MM_VERSION=11.7.11 ./scripts/start-server.sh       # or 12.1.0, …
npx playwright test
npm run server:stop
```

The plugin is built to run unchanged on React 17, 18 and 19 (the server's own React is used at
runtime). See [CONTRIBUTING.md](CONTRIBUTING.md). Releases are cut by pushing a
`history-share/v*` tag; CI builds the plugin and attaches it to a GitHub Release.

## License

[Apache License 2.0](../../LICENSE). Built on the
[Mattermost plugin starter template](https://github.com/mattermost/mattermost-plugin-starter-template)
— see [NOTICE](../../NOTICE). Made by [Patika](https://patika.dev).
