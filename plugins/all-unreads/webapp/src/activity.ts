// Copyright (c) 2026-present Patika. All Rights Reserved.
// See LICENSE for license information.

// The Activity list: what was addressed to you in the last 30 days (mentions, replies in
// threads you follow, direct and group messages). Unlike Mattermost's read state, an item
// stays until you mark it done, so opening something never makes it disappear.

import type {Post} from './unreads';

export const ACTIVITY_DAYS = 30;
export const ACTIVITY_MS = ACTIVITY_DAYS * 24 * 60 * 60 * 1000;

// Done marks are saved as Mattermost preferences ("<category>--<item key>" = done-at time),
// so they follow you to every device. Category and name are limited to 32 characters.
export const DONE_CATEGORY = 'pp_all_unreads_done';

// Messages kept per item; the panel shows the newest few.
const POSTS_PER_ITEM = 10;

export type ActivityKind = 'mention' | 'thread' | 'direct';

export type ActivityItem = {
    key: string; // m:<post id>, t:<thread id>, d:<channel id> (at most 28 characters)
    kind: ActivityKind;
    channelId: string;
    at: number; // the newest message by someone else
    posts: Post[]; // messages by others, oldest first
    root?: Post; // a thread's root post, shown for context
    mentioned: boolean; // you were mentioned (a mention, or a reply that mentions you)
};

export type MentionUser = {
    username: string;
    first_name?: string;
    notify_props?: {mention_keys?: string; first_name?: string};
};

// The search terms of Mattermost's own Recent mentions: your username, your custom mention
// keys and (if it notifies you) your first name, each quoted. @channel, @all and @here are left
// out, as in Recent mentions.
export function mentionTerms(user: MentionUser): string {
    const keys = (user.notify_props?.mention_keys || '').split(',').map((k) => k.trim()).filter(Boolean);
    if (user.notify_props?.first_name === 'true' && user.first_name) {
        keys.push(user.first_name);
    }
    keys.push(`@${user.username}`);
    const unique = Array.from(new Set(keys)).filter((k) => !['@channel', '@all', '@here'].includes(k));
    return unique.map((k) => `"${k.replace(/"/g, '')}"`).join(' ');
}

// Someone else's real message from the last 30 days.
function fromOthers(p: Post, me: string, since: number): boolean {
    return p.user_id !== me && !p.delete_at && !p.type?.startsWith('system_') && p.create_at >= since;
}

const oldestFirst = (posts: Post[]) => [...posts].sort((a, b) => a.create_at - b.create_at);

// A followed thread: its replies by others. None in the last 30 days, no item.
export function threadItem(root: Post, posts: Post[], me: string, since: number): ActivityItem | null {
    const replies = oldestFirst(posts.filter((p) => p.root_id === root.id && fromOthers(p, me, since))).slice(-POSTS_PER_ITEM);
    if (!replies.length) {
        return null;
    }
    return {key: `t:${root.id}`, kind: 'thread', channelId: root.channel_id, at: replies[replies.length - 1].create_at, posts: replies, root, mentioned: false};
}

// A direct or group message channel: its messages by others (root posts only with collapsed
// threads on; replies belong to the thread's item).
export function directItem(channelId: string, posts: Post[], me: string, since: number, collapsedThreads: boolean): ActivityItem | null {
    const messages = oldestFirst(posts.filter((p) => p.channel_id === channelId && fromOthers(p, me, since) && !(collapsedThreads && p.root_id))).slice(-POSTS_PER_ITEM);
    if (!messages.length) {
        return null;
    }
    return {key: `d:${channelId}`, kind: 'direct', channelId, at: messages[messages.length - 1].create_at, posts: messages, mentioned: false};
}

// Puts everything together. A mention inside a followed thread or a direct message that
// already has an item marks that item instead of being listed twice.
export function buildActivity(input: {mentions: Post[]; threads: ActivityItem[]; directs: ActivityItem[]; me: string; since: number}): ActivityItem[] {
    const threads = new Map(input.threads.map((t) => [t.key, {...t}]));
    const directs = new Map(input.directs.map((d) => [d.key, {...d}]));
    const items: ActivityItem[] = [];
    const seen = new Set<string>();
    for (const p of input.mentions) {
        if (!fromOthers(p, input.me, input.since) || seen.has(p.id)) {
            continue;
        }
        seen.add(p.id);
        const thread = p.root_id ? threads.get(`t:${p.root_id}`) : undefined;
        const direct = directs.get(`d:${p.channel_id}`);
        if (thread && thread.posts.some((r) => r.id === p.id)) {
            thread.mentioned = true;
        } else if (direct && direct.posts.some((r) => r.id === p.id)) {
            direct.mentioned = true;
        } else {
            items.push({key: `m:${p.id}`, kind: 'mention', channelId: p.channel_id, at: p.create_at, posts: [p], mentioned: true});
        }
    }
    return [...items, ...threads.values(), ...directs.values()].sort((a, b) => b.at - a.at);
}

// Done when it was marked done after its newest message: a new reply or message brings it back.
export function isDone(item: ActivityItem, done: Record<string, number>): boolean {
    return (done[item.key] || 0) >= item.at;
}

// The messages to show: in "Not done", only those since it was last marked done.
export function shownPosts(item: ActivityItem, done: Record<string, number>, onlyNew: boolean, max: number): Post[] {
    const after = onlyNew ? done[item.key] || 0 : 0;
    return item.posts.filter((p) => p.create_at > after).slice(-max);
}

// Done marks older than the Activity window, to delete when saving new ones.
export function expiredDone(done: Record<string, number>, now: number): string[] {
    return Object.entries(done).filter(([, at]) => at < now - ACTIVITY_MS).map(([key]) => key);
}

// Done marks from the user's preferences ("<category>--<name>" → {value}).
export function doneFromPreferences(prefs: Record<string, {category?: string; name?: string; value?: string}> | undefined): Record<string, number> {
    const done: Record<string, number> = {};
    for (const pref of Object.values(prefs || {})) {
        const at = Number(pref?.value);
        if (pref?.category === DONE_CATEGORY && pref.name && at > 0) {
            done[pref.name] = at;
        }
    }
    return done;
}
