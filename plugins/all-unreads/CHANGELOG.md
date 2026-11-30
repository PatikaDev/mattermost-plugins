# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/).

## [1.2.0] — 2026-11-30

### Added
- **Activity** tab next to Unreads: mentions, replies in threads you follow, and direct and
  group messages from the last 30 days. An item stays under **Not done** until you mark it
  **Done**, even after you open it; new messages bring it back. **All** shows done items with
  **Undo done**, and **Mark all done** clears the list. Done marks are saved as Mattermost
  preferences, so they sync across devices.

## [1.1.1] — 2026-11-30

### Changed
- The app bar icon is now a full-colour inbox, so it stands out like the Google Meet logo next to it.

## [1.1.0] — 2026-11-30

### Added
- **Unread threads** in the panel: each followed thread with new replies, in channels and
  direct or group messages, shows its root post and unread replies, mentions first. Reading
  them here doesn't mark the thread read; **Mark as read** does, and **Open** goes to the
  thread in the Threads view. Up to 25 threads, with a link to the Threads view for the rest.
  Replaces the one-line unread threads summary.

### Changed
- Verified on Mattermost 11.7 and 12.1.

## [1.0.0] — 2026-10-19

### Added
- **All unreads** panel opened from an app bar icon that shows the number of unread channels
  (highlighted when you were mentioned).
- Unread messages grouped by channel — sender, time and text rendered like in Mattermost —
  mentions first, then most recently active; up to 5 messages per channel with a link for more.
- **Open** (jumps to the first unread message), **Mark as read** per channel and **Mark all as
  read** with confirmation, using Mattermost's own `mark_read` endpoint.
- Unread threads summary with a shortcut to the Threads view (collapsed reply threads on).
- Live updates as messages arrive or channels are read elsewhere; counts follow the sidebar's
  rules (root posts with collapsed threads, muted channels only on mentions).
- One build for Mattermost 10.11+, verified on 11.7 and 12.0.
