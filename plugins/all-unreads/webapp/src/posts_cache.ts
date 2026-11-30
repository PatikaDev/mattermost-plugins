// Copyright (c) 2026-present Patika. All Rights Reserved.
// See LICENSE for license information.

// Unread posts per channel, unread threads with their unread replies, and the people who wrote
// them. A channel's posts or a thread's replies are reloaded only when its key changes (new
// messages, or read elsewhere); the thread list only when the store's threads key changes.

import {useEffect, useState} from 'react';

import {recentPosts, threadPosts, unreadThreads, usersByIds, type User} from './api';
import {collapsedThreads, currentUserId, profile} from './state';
import {sortThreads, threadKey, unreadKey, unreadPosts, unreadReplies, type Post, type Thread, type UnreadChannel} from './unreads';

// How many unread threads the panel lists; the rest are a link to the Threads view.
export const THREADS_SHOWN = 25;

type Entry = {key: string; loading: boolean; posts: Post[]; error: string};
type ThreadList = {key: string; loading: boolean; threads: Thread[]; total: number; error: string};

const entries = new Map<string, Entry>(); // by channel id, and by thread (root post) id
let threadList: ThreadList = {key: '', loading: false, threads: [], total: 0, error: ''};
const users = new Map<string, User>();
const listeners = new Set<() => void>();

function changed() {
    listeners.forEach((l) => l());
}

export async function loadUsers(ids: string[]) {
    const missing = Array.from(new Set(ids)).filter((id) => !users.has(id) && !profile(id));
    if (!missing.length) {
        return;
    }
    try {
        for (const u of await usersByIds(missing)) {
            users.set(u.id, u);
        }
    } catch {
        // Names fall back to "Someone".
    }
}

async function load(u: UnreadChannel, key: string) {
    entries.set(u.channel.id, {key, loading: true, posts: entries.get(u.channel.id)?.posts || [], error: ''});
    changed();
    try {
        const posts = unreadPosts(await recentPosts(u.channel.id), u.lastViewedAt, currentUserId(), collapsedThreads());
        await loadUsers(posts.map((p) => p.user_id));
        if (entries.get(u.channel.id)?.key === key) {
            entries.set(u.channel.id, {key, loading: false, posts, error: ''});
        }
    } catch (err) {
        if (entries.get(u.channel.id)?.key === key) {
            entries.set(u.channel.id, {key, loading: false, posts: [], error: (err as Error).message});
        }
    }
    changed();
}

async function loadReplies(t: Thread, key: string) {
    entries.set(t.id, {key, loading: true, posts: entries.get(t.id)?.posts || [], error: ''});
    changed();
    try {
        const posts = unreadReplies(await threadPosts(t.id), t, currentUserId());
        await loadUsers(posts.map((p) => p.user_id));
        if (entries.get(t.id)?.key === key) {
            entries.set(t.id, {key, loading: false, posts, error: ''});
        }
    } catch (err) {
        if (entries.get(t.id)?.key === key) {
            entries.set(t.id, {key, loading: false, posts: [], error: (err as Error).message});
        }
    }
    changed();
}

async function loadThreads(teamId: string, key: string) {
    threadList = {...threadList, key, loading: true, error: ''};
    changed();
    try {
        const res = await unreadThreads(currentUserId(), teamId, THREADS_SHOWN);
        const threads = sortThreads((res?.threads || []).filter((t) => t.post && (t.unread_replies > 0 || t.unread_mentions > 0)));
        await loadUsers(threads.map((t) => t.post.user_id));
        if (threadList.key !== key) {
            return;
        }
        threadList = {key, loading: false, threads, total: Math.max(res?.total_unread_threads || 0, threads.length), error: ''};
        for (const t of threads) {
            const k = threadKey(t);
            if (entries.get(t.id)?.key !== k) {
                loadReplies(t, k);
            }
        }
    } catch (err) {
        if (threadList.key === key) {
            threadList = {...threadList, loading: false, error: (err as Error).message};
        }
    }
    changed();
}

export const threadsCache = {
    sync(teamId: string, key: string) {
        if (key && threadList.key !== key) {
            loadThreads(teamId, key);
        }
    },
    list: (): ThreadList => threadList,
};

export const postsCache = {
    sync(unreads: UnreadChannel[]) {
        for (const u of unreads) {
            const key = unreadKey(u);
            if (entries.get(u.channel.id)?.key !== key) {
                load(u, key);
            }
        }
    },
    get: (channelId: string): Entry | undefined => entries.get(channelId),
    user: (id: string): User | undefined => profile(id) || users.get(id),
    subscribe(listener: () => void): () => void {
        listeners.add(listener);
        return () => {
            listeners.delete(listener);
        };
    },
};

export function usePostsCache(): number {
    const [version, setVersion] = useState(0);
    useEffect(() => postsCache.subscribe(() => setVersion((v) => v + 1)), []);
    return version;
}
