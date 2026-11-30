// Copyright (c) 2026-present Patika. All Rights Reserved.
// See LICENSE for license information.

import type {Post, Thread} from './unreads';

export type User = {id: string; username: string; first_name?: string; last_name?: string; nickname?: string; last_picture_update?: number};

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

async function call<T>(method: string, url: string, body?: unknown): Promise<T> {
    const res = await fetch(root() + url, {method, headers: headers(), credentials: 'same-origin', body: body === undefined ? undefined : JSON.stringify(body)});
    if (!res.ok) {
        let message = 'Something went wrong. Please try again.';
        try {
            message = (await res.json()).message || message;
        } catch {
            // Non-JSON error body: keep the generic message.
        }
        throw new Error(message);
    }
    const text = await res.text();
    return (text ? JSON.parse(text) : undefined) as T;
}

// The channel's latest posts (newest first from the server); unread ones are picked client-side.
export async function recentPosts(channelId: string, perPage = 30): Promise<Post[]> {
    const res = await call<{order: string[]; posts: Record<string, Post>}>('GET', `/api/v4/channels/${channelId}/posts?page=0&per_page=${perPage}`);
    return (res?.order || []).map((id) => res.posts[id]).filter(Boolean);
}

// Marks channels as read in one call (the same endpoint as the sidebar's "Mark as read").
export const markRead = (channelIds: string[]) => call<unknown>('POST', '/api/v4/channels/members/me/mark_read', channelIds);

// Your followed threads with unread replies in a team (direct and group messages included).
// Reading them doesn't mark anything as read.
export const unreadThreads = (userId: string, teamId: string, perPage: number) =>
    call<{threads?: Thread[]; total_unread_threads?: number}>('GET', `/api/v4/users/${userId}/teams/${teamId}/threads?unread=true&per_page=${perPage}`);

// Every post in a thread, root included. Unlike opening the thread, this doesn't mark it read.
export async function threadPosts(rootId: string): Promise<Post[]> {
    const res = await call<{order: string[]; posts: Record<string, Post>}>('GET', `/api/v4/posts/${rootId}/thread`);
    return (res?.order || []).map((id) => res.posts[id]).filter(Boolean);
}

// Marks a thread read up to `at` (the same call the Threads view makes when you open one).
export const markThreadRead = (userId: string, teamId: string, threadId: string, at: number) =>
    call<unknown>('PUT', `/api/v4/users/${userId}/teams/${teamId}/threads/${threadId}/read/${at}`);

// Messages matching the terms in every team, newest first (Mattermost's Recent mentions search).
export async function searchPosts(terms: string, perPage: number): Promise<Post[]> {
    const res = await call<{order: string[]; posts: Record<string, Post>}>('POST', '/api/v4/posts/search', {terms, is_or_search: true, include_deleted_channels: false, time_zone_offset: 0, page: 0, per_page: perPage});
    return (res?.order || []).map((id) => res.posts[id]).filter(Boolean);
}

// Every thread you follow in a team (read or not), latest replies first.
export const followedThreads = (userId: string, teamId: string, perPage: number) =>
    call<{threads?: Thread[]}>('GET', `/api/v4/users/${userId}/teams/${teamId}/threads?per_page=${perPage}`);

export type Preference = {user_id: string; category: string; name: string; value?: string};

export const savePreferences = (userId: string, prefs: Preference[]) => call<unknown>('PUT', `/api/v4/users/${userId}/preferences`, prefs);
export const deletePreferences = (userId: string, prefs: Preference[]) => call<unknown>('POST', `/api/v4/users/${userId}/preferences/delete`, prefs);

export const usersByIds = (ids: string[]) => call<User[]>('POST', '/api/v4/users/ids', ids);

export const avatarUrl = (u: {id: string; last_picture_update?: number}) => `${root()}/api/v4/users/${u.id}/image?_=${u.last_picture_update || 0}`;
