// Copyright (c) 2026-present Patika. All Rights Reserved.
// See LICENSE for license information.

// Reads the host webapp's Redux state (set once in initialize) and turns it into unread data.
// Only hooks available since React 16.8: the host webapp's React is used at runtime.

import {useEffect, useState} from 'react';
import type {Store} from 'redux';

import {doneFromPreferences, type MentionUser} from './activity';
import {collapsedThreadsOn, computeUnreads, type Channel, type UnreadChannel} from './unreads';

let store: Store<any> | null = null;

export function setStore(s: Store<any>) {
    store = s;
}

export function dispatch(action: unknown) {
    store?.dispatch(action as never);
}

const s = () => store?.getState();

export function currentUserId(): string {
    return s()?.entities.users.currentUserId || '';
}

export function currentUser(): (MentionUser & {id: string}) | undefined {
    const st = s();
    return st?.entities.users.profiles[st.entities.users.currentUserId];
}

// Your direct and group message channels with messages since `since`, most recent first.
export function recentDirectChannels(since: number, limit: number): Channel[] {
    const st = s();
    if (!st) {
        return [];
    }
    const {channels, myMembers} = st.entities.channels;
    return Object.keys(myMembers || {}).
        map((id) => channels[id] as Channel | undefined).
        filter((c): c is Channel => Boolean(c && (c.type === 'D' || c.type === 'G') && !c.delete_at && c.last_post_at >= since)).
        sort((a, b) => b.last_post_at - a.last_post_at).
        slice(0, limit);
}

export function currentTeamId(): string {
    return s()?.entities.teams.currentTeamId || '';
}

export function channelById(channelId: string): Channel | undefined {
    return s()?.entities.channels.channels[channelId];
}

export function currentTeamName(): string {
    const st = s();
    return st?.entities.teams.teams[st.entities.teams.currentTeamId]?.name || '';
}

export function collapsedThreads(): boolean {
    const st = s();
    return collapsedThreadsOn(st?.entities.general.config.CollapsedThreads, st?.entities.preferences.myPreferences['display_settings--collapsed_reply_threads']?.value);
}

export function uses24h(): boolean {
    return s()?.entities.preferences.myPreferences['display_settings--use_military_time']?.value === 'true';
}

export function profile(userId: string) {
    return s()?.entities.users.profiles[userId];
}

// threadsKey changes whenever a followed thread gets new replies or is read (Mattermost updates
// its thread counts and entries from websocket events), so the thread list is reloaded only then.
export type Snapshot = {unreads: UnreadChannel[]; unreadThreads: number; threadMentions: number; threadsKey: string; activityKey: string; done: Record<string, number>};

// activityKey changes when something may have been added to Activity: a mention, a new message
// in a direct or group message or in the channel you're viewing, or a new reply in a thread.
function activityKey(st: any, teamId: string): string {
    const {channels, myMembers, currentChannelId} = st.entities.channels;
    let mentions = 0;
    const directs: string[] = [];
    for (const m of Object.values<any>(myMembers || {})) {
        mentions += m.mention_count || 0;
        const c = channels[m.channel_id];
        if (c && (c.type === 'D' || c.type === 'G' || c.id === currentChannelId)) {
            directs.push(`${c.id}:${c.last_post_at}`);
        }
    }
    const threads = Object.values<any>(st.entities.threads?.threads || {}).map((t) => `${t.id}:${t.last_reply_at}`);
    return [teamId, mentions, ...directs.sort(), ...threads.sort()].join('|');
}

function threadsKey(st: any, teamId: string, counts?: {total_unread_threads?: number; total_unread_mentions?: number}): string {
    const entries = Object.values<any>(st.entities.threads?.threads || {}).
        filter((t) => t.unread_replies > 0 || t.unread_mentions > 0).
        map((t) => `${t.id}:${t.last_reply_at}:${t.last_viewed_at}:${t.unread_replies}`).
        sort();
    return [teamId, counts?.total_unread_threads || 0, counts?.total_unread_mentions || 0, ...entries].join('|');
}

function snapshot(): Snapshot {
    const st = s();
    if (!st) {
        return {unreads: [], unreadThreads: 0, threadMentions: 0, threadsKey: '', activityKey: '', done: {}};
    }
    const teamId = st.entities.teams.currentTeamId;
    const crt = collapsedThreads();
    const threadCounts = crt ? (st.entities.threads?.countsIncludingDirect?.[teamId] || st.entities.threads?.counts?.[teamId]) : null;
    return {
        unreads: computeUnreads({
            channels: st.entities.channels.channels,
            members: st.entities.channels.myMembers,
            counts: st.entities.channels.messageCounts || {},
            teamId,
            collapsedThreads: crt,
            currentChannelId: st.entities.channels.currentChannelId,
        }),
        unreadThreads: threadCounts?.total_unread_threads || 0,
        threadMentions: threadCounts?.total_unread_mentions || 0,
        threadsKey: crt ? threadsKey(st, teamId, threadCounts) : '',
        activityKey: activityKey(st, teamId),
        done: doneFromPreferences(st.entities.preferences.myPreferences),
    };
}

// Recomputes on store changes, but only re-renders when the unread picture actually changed.
export function useSnapshot(): Snapshot {
    const [snap, setSnap] = useState(snapshot);
    useEffect(() => {
        let last = JSON.stringify(snap);
        const check = () => {
            const next = snapshot();
            const sig = JSON.stringify(next);
            if (sig !== last) {
                last = sig;
                setSnap(next);
            }
        };
        check();
        return store ? store.subscribe(check) : undefined;
    }, []); // eslint-disable-line react-hooks/exhaustive-deps
    return snap;
}

// "~Town Square", "@alice", or a group's names.
export function channelTitle(channel: UnreadChannel['channel']): string {
    if (channel.type === 'D') {
        const me = currentUserId();
        const otherId = channel.name.split('__').find((id) => id !== me) || me;
        const other = profile(otherId);
        return other ? `@${other.username}` : 'Direct message';
    }
    if (channel.type === 'G') {
        return channel.display_name || 'Group message';
    }
    return channel.display_name || channel.name;
}

// Where a message was posted: "~Town Square", "@alice" or a group's names.
export function placeName(channelId: string): string {
    const channel = channelById(channelId);
    if (!channel) {
        return 'A channel';
    }
    const prefix = channel.type === 'O' || channel.type === 'P' ? '~' : '';
    return `${prefix}${channelTitle(channel)}`;
}

// Where "Open" goes: the first unread post (Mattermost scrolls there and marks the channel
// read when you view it), or the channel itself.
export function openPath(channel: UnreadChannel['channel'], firstUnreadPostId?: string): string {
    const team = currentTeamName();
    if (firstUnreadPostId) {
        return `/${team}/pl/${firstUnreadPostId}`;
    }
    if (channel.type === 'D') {
        const t = channelTitle(channel);
        return t.startsWith('@') ? `/${team}/messages/${t}` : `/${team}/channels/${channel.name}`;
    }
    if (channel.type === 'G') {
        return `/${team}/messages/${channel.name}`;
    }
    return `/${team}/channels/${channel.name}`;
}

declare global {
    interface Window {
        WebappUtils?: {browserHistory?: {push: (path: string) => void}};
        PostUtils?: {formatText: (text: string, options?: Record<string, unknown>) => string; messageHtmlToComponent: (html: string, ...args: unknown[]) => JSX.Element};
    }
}

export function navigate(path: string) {
    if (window.WebappUtils?.browserHistory) {
        window.WebappUtils.browserHistory.push(path);
    } else {
        window.location.assign((window.basename || '') + path);
    }
}
