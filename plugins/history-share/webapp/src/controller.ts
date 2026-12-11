// Copyright (c) 2026-present Patika. All Rights Reserved.
// See LICENSE for license information.

// Watches which channel you're in and decides when to offer the earlier conversation's history:
// - right after "Add Members" (you land in a brand-new group grown out of the one you were in):
//   the dialog opens straight away;
// - later, in a group that continued an earlier one you were part of: a small bar offers it.
// Sharing converts the earlier group into a private channel (Mattermost keeps its history) and
// adds the people who weren't in it.

import {useEffect, useState} from 'react';
import type {Store} from 'redux';

import {ApiError, addMembers, convertToChannel, memberIds, postsSince, savePreferences, usersByIds, type User} from './api';
import {CONTINUED_WITHIN_MS, addedUserIds, channelSlug, continuedFrom, defaultDisplayName, earlierCandidates, hasMessages, isStrictSubset, justAdded, type Group} from './logic';

export const PREF_CATEGORY = 'pp_history_share'; // name = the new group's id; value = dismissed | shared

const CANDIDATES = 15;

export type Offer = {
    mode: 'just-added' | 'earlier';
    oldId: string;
    newId: string;
    oldMembers: string[];
    newMembers: string[];
};

type State = {offer: Offer | null; dialogOpen: boolean};

let reduxStore: Store<any> | null = null;
let state: State = {offer: null, dialogOpen: false};
const listeners = new Set<() => void>();
const checked = new Set<string>(); // groups already looked at in this session

function set(next: Partial<State>) {
    state = {...state, ...next};
    listeners.forEach((l) => l());
}

const st = () => reduxStore?.getState();
const me = (): string => st()?.entities?.users?.currentUserId || '';
export const myId = me;
const channel = (id: string): Group | undefined => st()?.entities?.channels?.channels?.[id];
export const currentChannelId = (): string => st()?.entities?.channels?.currentChannelId || '';

function decided(groupId: string): boolean {
    return Boolean(st()?.entities?.preferences?.myPreferences?.[`${PREF_CATEGORY}--${groupId}`]);
}

function myGroups(): Group[] {
    const chans = st()?.entities?.channels;
    return Object.keys(chans?.myMembers || {}).map((id) => chans.channels[id]).filter(Boolean);
}

// The old group's newest message from before `current` was made (system messages count too:
// they still mean the group was in use).
async function lastBefore(old: Group, current: Group): Promise<number | undefined> {
    if ((old.last_post_at || 0) < current.create_at) {
        return old.last_post_at;
    }
    const posts = await postsSince(old.id, current.create_at - CONTINUED_WITHIN_MS);
    const before = posts.filter((p) => !p.delete_at && p.create_at < current.create_at).map((p) => p.create_at);
    return before.length ? Math.max(...before) : undefined;
}

async function check(prevId: string, currentId: string) {
    const current = channel(currentId);
    if (!current || current.type !== 'G' || checked.has(currentId) || decided(currentId)) {
        return;
    }
    checked.add(currentId);
    const currentMembers = await memberIds(currentId);
    const prev = channel(prevId);

    if (prev?.type === 'G') {
        const prevMembers = await memberIds(prevId);
        if (justAdded(prev, prevMembers, current, currentMembers, Date.now())) {
            set({offer: {mode: 'just-added', oldId: prevId, newId: currentId, oldMembers: prevMembers, newMembers: currentMembers}, dialogOpen: true});
            return;
        }
    }

    // The most recently active earlier group you were in whose people are all in this one.
    for (const old of earlierCandidates(current, myGroups(), CANDIDATES)) {
        const oldMembers = await memberIds(old.id); // eslint-disable-line no-await-in-loop
        if (oldMembers.includes(me()) && isStrictSubset(oldMembers, currentMembers)) {
            if (continuedFrom(await lastBefore(old, current), current)) { // eslint-disable-line no-await-in-loop
                set({offer: {mode: 'earlier', oldId: old.id, newId: currentId, oldMembers, newMembers: currentMembers}, dialogOpen: false});
            }
            return;
        }
    }
}

export function start(s: Store<any>) {
    reduxStore = s;
    let last = currentChannelId();
    const run = (prevId: string, id: string) => check(prevId, id).catch(() => {
        checked.delete(id); // try again next time this group is opened
    });
    run('', last);
    return s.subscribe(() => {
        const id = currentChannelId();
        if (id && id !== last) {
            const prevId = last;
            last = id;
            run(prevId, id);
        }
    });
}

async function remember(groupId: string, value: 'dismissed' | 'shared') {
    await savePreferences(me(), [{user_id: me(), category: PREF_CATEGORY, name: groupId, value}]);
}

export async function dismiss() {
    const offer = state.offer;
    set({offer: null, dialogOpen: false});
    if (offer) {
        await remember(offer.newId, 'dismissed').catch(() => undefined);
    }
}

export const openDialog = () => set({dialogOpen: true});

// Closing without choosing (Escape, ×) means "later": the offer stays as the bar in the group.
export const closeDialog = () => set({dialogOpen: false, offer: state.offer && {...state.offer, mode: 'earlier'}});

// People's names for the dialog: first name, else username.
export async function names(ids: string[]): Promise<Record<string, User>> {
    const profiles = st()?.entities?.users?.profiles || {};
    const missing = ids.filter((id) => !profiles[id]);
    const fetched = missing.length ? await usersByIds(missing) : [];
    const out: Record<string, User> = {};
    for (const id of ids) {
        out[id] = profiles[id] || fetched.find((u) => u.id === id) || {id, username: 'someone'};
    }
    return out;
}

export const shortName = (u: User) => u.first_name || u.username;

export function suggestedName(offer: Offer, users: Record<string, User>): string {
    const others = offer.newMembers.filter((id) => id !== me()).map((id) => shortName(users[id])).sort((a, b) => a.localeCompare(b));
    return defaultDisplayName(others.concat(shortName(users[me()])));
}

function randomSuffix() {
    return Math.random().toString(36).slice(2, 6);
}

// Converts the earlier group to a private channel, adds the new people and opens it. The empty
// new group is hidden from your sidebar.
export async function share(offer: Offer, displayName: string): Promise<string> {
    const teams = st()?.entities?.teams;
    const teamId: string = teams?.currentTeamId || '';
    const teamName: string = teams?.teams?.[teamId]?.name || '';
    let converted;
    try {
        converted = await convertToChannel(offer.oldId, teamId, channelSlug(displayName), displayName);
    } catch (err) {
        if (!(err instanceof ApiError) || !(/exist|taken|name/i).test(err.message + err.id)) {
            throw err;
        }
        converted = await convertToChannel(offer.oldId, teamId, channelSlug(displayName, randomSuffix()), displayName);
    }
    await addMembers(converted.id, addedUserIds(offer.oldMembers, offer.newMembers));

    const prefs = [{user_id: me(), category: PREF_CATEGORY, name: offer.newId, value: 'shared'}];
    if (!hasMessages(channel(offer.newId))) {
        prefs.push({user_id: me(), category: 'group_channel_show', name: offer.newId, value: 'false'});
    }
    await savePreferences(me(), prefs).catch(() => undefined);
    set({offer: null, dialogOpen: false});
    return `/${teamName}/channels/${converted.name}`;
}

export function useController(): State {
    const [, setVersion] = useState(0);
    useEffect(() => {
        const l = () => setVersion((v) => v + 1);
        listeners.add(l);
        return () => {
            listeners.delete(l);
        };
    }, []);
    return state;
}

// Test hooks.
export const testing = {
    reset() {
        state = {offer: null, dialogOpen: false};
        checked.clear();
    },
    check,
    get state() {
        return state;
    },
};
