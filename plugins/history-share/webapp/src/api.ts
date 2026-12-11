// Copyright (c) 2026-present Patika. All Rights Reserved.
// See LICENSE for license information.

// Mattermost REST calls, made as the signed-in user (their own permissions apply).

export type User = {id: string; username: string; first_name?: string; last_name?: string; nickname?: string};
export type Post = {id: string; create_at: number; type: string; delete_at?: number};
export type Preference = {user_id: string; category: string; name: string; value: string};

declare global {
    interface Window {
        basename?: string;
    }
}

const root = () => window.basename || '';

// Cookie-authenticated requests must identify as the web app, and writes need the CSRF token.
function headers(): Record<string, string> {
    const csrf = document.cookie.split('; ').find((c) => c.startsWith('MMCSRF='))?.split('=')[1] || '';
    return {'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest', 'X-CSRF-Token': csrf};
}

export class ApiError extends Error {
    constructor(message: string, readonly id: string) {
        super(message);
    }
}

async function call<T>(method: string, url: string, body?: unknown): Promise<T> {
    const res = await fetch(root() + url, {method, headers: headers(), credentials: 'same-origin', body: body === undefined ? undefined : JSON.stringify(body)});
    if (!res.ok) {
        let message = 'Something went wrong. Please try again.';
        let id = '';
        try {
            const json = await res.json();
            message = json.message || message;
            id = json.id || '';
        } catch {
            // Non-JSON error body: keep the generic message.
        }
        throw new ApiError(message, id);
    }
    const text = await res.text();
    return (text ? JSON.parse(text) : undefined) as T;
}

// A group message's people never change (adding people makes a new group), so they're cached
// for good in this browser.
const CACHE = 'history-share:members:';

export async function memberIds(channelId: string): Promise<string[]> {
    try {
        const cached = window.localStorage.getItem(CACHE + channelId);
        if (cached) {
            return JSON.parse(cached);
        }
    } catch {
        // Storage unavailable: just fetch.
    }
    const members = await call<Array<{user_id: string}>>('GET', `/api/v4/channels/${channelId}/members?per_page=20`);
    const ids = members.map((m) => m.user_id).sort();
    try {
        window.localStorage.setItem(CACHE + channelId, JSON.stringify(ids));
    } catch {
        // Full or unavailable storage only costs a refetch.
    }
    return ids;
}

// Messages posted (or edited) since `since`, any order.
export async function postsSince(channelId: string, since: number): Promise<Post[]> {
    const res = await call<{posts?: Record<string, Post>}>('GET', `/api/v4/channels/${channelId}/posts?since=${since}`);
    return Object.values(res?.posts || {});
}

export type Channel = {id: string; name: string; display_name: string; type: string; team_id: string};

// Mattermost's own "Convert to Private Channel": same channel, history and people kept.
export const convertToChannel = (groupId: string, teamId: string, name: string, displayName: string) =>
    call<Channel>('POST', `/api/v4/channels/${groupId}/convert_to_channel`, {channel_id: groupId, team_id: teamId, name, display_name: displayName});

export const addMembers = (channelId: string, userIds: string[]) =>
    call<unknown>('POST', `/api/v4/channels/${channelId}/members`, {user_ids: userIds});

export const savePreferences = (userId: string, prefs: Preference[]) => call<unknown>('PUT', `/api/v4/users/${userId}/preferences`, prefs);

export const usersByIds = (ids: string[]) => call<User[]>('POST', '/api/v4/users/ids', ids);
