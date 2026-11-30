// Copyright (c) 2026-present Patika. All Rights Reserved.
// See LICENSE for license information.

// Loads the Activity list and saves done marks. A thread's or direct message's messages are
// fetched again only when it changes; reloads are coalesced while one is running.

import {useEffect, useState} from 'react';

import {buildActivity, directItem, expiredDone, mentionTerms, threadItem, ACTIVITY_MS, DONE_CATEGORY, type ActivityItem} from './activity';
import {deletePreferences, followedThreads, recentPosts, savePreferences, searchPosts, threadPosts, type Preference} from './api';
import {loadUsers} from './posts_cache';
import {collapsedThreads, currentTeamId, currentUser, recentDirectChannels} from './state';
import type {Post} from './unreads';

const MENTIONS = 100; // newest search results
const THREADS = 30; // most recently active followed threads
const DIRECTS = 20; // most recently active direct and group messages
const PARALLEL = 6;
const RELOAD_DELAY_MS = 2000;

type State = {key: string; loading: boolean; loaded: boolean; items: ActivityItem[]; error: string};

let state: State = {key: '', loading: false, loaded: false, items: [], error: ''};
const fetched = new Map<string, {key: string; posts: Post[]}>(); // by thread or channel id
const listeners = new Set<() => void>();
let running = false;
let queued: string | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;

// Done marks saved here but not yet echoed back by Mattermost (0 = undone).
let pendingDone: Record<string, number> = {};

function changed() {
    listeners.forEach((l) => l());
}

// Runs the tasks a few at a time; a failed task leaves its entry missing (the item is skipped).
async function inPool(tasks: Array<() => Promise<void>>) {
    let next = 0;
    const worker = async () => {
        while (next < tasks.length) {
            const task = tasks[next++];
            await task().catch(() => undefined); // eslint-disable-line no-await-in-loop
        }
    };
    await Promise.all(Array.from({length: Math.min(PARALLEL, tasks.length)}, worker));
}

function refetch(id: string, key: string, get: () => Promise<Post[]>) {
    return async () => {
        if (fetched.get(id)?.key !== key) {
            fetched.set(id, {key, posts: await get()});
        }
    };
}

async function load(key: string) {
    running = true;
    state = {...state, key, loading: true, error: ''};
    changed();
    try {
        const me = currentUser();
        const teamId = currentTeamId();
        if (!me || !teamId) {
            throw new Error('Not signed in.');
        }
        const since = Date.now() - ACTIVITY_MS;
        const crt = collapsedThreads();
        const [mentions, threadList] = await Promise.all([
            searchPosts(mentionTerms(me), MENTIONS),
            crt ? followedThreads(me.id, teamId, THREADS) : Promise.resolve({threads: []}),
        ]);
        const threads = (threadList?.threads || []).filter((t) => t.post && t.last_reply_at >= since);
        const directs = recentDirectChannels(since, DIRECTS);
        await inPool([
            ...threads.map((t) => refetch(t.id, `${t.last_reply_at}:${t.reply_count}`, () => threadPosts(t.id))),
            ...directs.map((c) => refetch(c.id, String(c.last_post_at), () => recentPosts(c.id))),
        ]);

        const threadItems = threads.map((t) => threadItem(t.post, fetched.get(t.id)?.posts || [], me.id, since)).filter((i): i is ActivityItem => Boolean(i));
        const directItems = directs.map((c) => directItem(c.id, fetched.get(c.id)?.posts || [], me.id, since, crt)).filter((i): i is ActivityItem => Boolean(i));
        const items = buildActivity({mentions, threads: threadItems, directs: directItems, me: me.id, since});
        await loadUsers(items.flatMap((i) => [...i.posts.map((p) => p.user_id), ...(i.root ? [i.root.user_id] : [])]));
        state = {key, loading: false, loaded: true, items, error: ''};
    } catch (err) {
        state = {...state, loading: false, error: (err as Error).message};
    }
    running = false;
    changed();
    if (queued !== null) {
        const k = queued;
        queued = null;
        load(k);
    }
}

function start(key: string) {
    if (running) {
        queued = key;
    } else {
        load(key);
    }
}

export const activityCache = {

    // Reloads when the key changed: right away the first time, then shortly after (so a burst of
    // messages is one reload).
    sync(key: string) {
        if (state.loaded && key === state.key) {
            return;
        }
        clearTimeout(timer);
        timer = setTimeout(() => start(key), state.loaded ? RELOAD_DELAY_MS : 0);
    },
    get: (): State => state,

    // Done marks from preferences, with the ones just saved here on top.
    done(fromPreferences: Record<string, number>): Record<string, number> {
        const done = {...fromPreferences};
        for (const [k, at] of Object.entries(pendingDone)) {
            if (at) {
                done[k] = at;
            } else {
                delete done[k];
            }
        }
        return done;
    },

    // Mattermost echoed the saved preferences back; they're the source of truth again.
    preferencesChanged() {
        pendingDone = {};
    },

    async markDone(items: ActivityItem[], fromPreferences: Record<string, number>) {
        const me = currentUser();
        if (!me || !items.length) {
            return;
        }
        const pref = (name: string, value?: string): Preference => ({user_id: me.id, category: DONE_CATEGORY, name, value});
        const saved = items.map((i) => pref(i.key, String(i.at)));
        const expired = expiredDone(fromPreferences, Date.now()).filter((k) => !items.some((i) => i.key === k)).map((k) => pref(k));
        for (let i = 0; i < saved.length; i += 100) {
            await savePreferences(me.id, saved.slice(i, i + 100)); // eslint-disable-line no-await-in-loop
        }
        for (const i of items) {
            pendingDone[i.key] = i.at;
        }
        changed();
        if (expired.length) {
            deletePreferences(me.id, expired.slice(0, 100)).catch(() => undefined); // tidy-up only
        }
    },

    async undo(item: ActivityItem) {
        const me = currentUser();
        if (!me) {
            return;
        }
        await deletePreferences(me.id, [{user_id: me.id, category: DONE_CATEGORY, name: item.key}]);
        pendingDone[item.key] = 0;
        changed();
    },

    subscribe(listener: () => void): () => void {
        listeners.add(listener);
        return () => {
            listeners.delete(listener);
        };
    },
};

export function useActivityCache(): number {
    const [version, setVersion] = useState(0);
    useEffect(() => activityCache.subscribe(() => setVersion((v) => v + 1)), []);
    return version;
}
