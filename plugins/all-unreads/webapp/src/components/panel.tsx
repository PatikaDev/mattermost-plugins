// Copyright (c) 2026-present Patika. All Rights Reserved.
// See LICENSE for license information.

import React, {useEffect, useState} from 'react';

import Activity from './activity';
import {displayName, Message} from './message';

import {isDone} from '../activity';
import {activityCache, useActivityCache} from '../activity_cache';
import {markRead, markThreadRead} from '../api';
import {postsCache, threadsCache, usePostsCache} from '../posts_cache';
import {channelTitle, currentTeamId, currentTeamName, currentUserId, navigate, openPath, placeName, useSnapshot, uses24h} from '../state';
import {threadKey, unreadKey, type Thread, type UnreadChannel} from '../unreads';

const SHOWN_PER_CHANNEL = 5;

type Tab = 'unreads' | 'activity';
const TAB_KEY = 'all-unreads:tab';

function savedTab(): Tab {
    try {
        return window.localStorage.getItem(TAB_KEY) === 'activity' ? 'activity' : 'unreads';
    } catch {
        return 'unreads';
    }
}

function saveTab(tab: Tab) {
    try {
        window.localStorage.setItem(TAB_KEY, tab);
    } catch {
        // Private windows: the tab just isn't remembered.
    }
}

function ChannelGroup({unread, use24h, busy, onMarkRead}: {unread: UnreadChannel; use24h: boolean; busy: boolean; onMarkRead: () => void}) {
    const entry = postsCache.get(unread.channel.id);
    const posts = entry?.posts || [];
    const shown = posts.slice(-SHOWN_PER_CHANNEL);
    const more = Math.max(unread.messages, posts.length) - shown.length;
    const prefix = unread.channel.type === 'O' || unread.channel.type === 'P' ? '~' : '';
    const open = () => navigate(openPath(unread.channel, posts[0]?.id));

    return (
        <section
            className='au-group'
            aria-label={`${prefix}${channelTitle(unread.channel)}`}
        >
            <header className='au-group__header'>
                <button
                    type='button'
                    className='au-group__title'
                    onClick={open}
                >
                    {prefix}{channelTitle(unread.channel)}
                </button>
                {unread.mentions > 0 && <span className='au-pill au-pill--mention'>{`@${unread.mentions}`}</span>}
                <span className='au-pill'>{`${unread.messages} new`}</span>
                <span className='au-group__actions'>
                    <button
                        type='button'
                        className='btn btn-sm btn-tertiary'
                        onClick={open}
                    >
                        {'Open'}
                    </button>
                    <button
                        type='button'
                        className='btn btn-sm btn-tertiary'
                        disabled={busy}
                        onClick={onMarkRead}
                    >
                        {'Mark as read'}
                    </button>
                </span>
            </header>
            {entry?.error && <div className='au-error'>{entry.error}</div>}
            {entry?.loading && !posts.length && <div className='au-muted au-loading'>{'Loading…'}</div>}
            {shown.length > 0 && (
                <ul className='au-messages'>
                    {shown.map((p) => (
                        <Message
                            key={p.id}
                            post={p}
                            use24h={use24h}
                        />
                    ))}
                </ul>
            )}
            {more > 0 && (
                <button
                    type='button'
                    className='au-more'
                    onClick={open}
                >
                    {`+${more} more — open channel`}
                </button>
            )}
        </section>
    );
}

// A thread's root post and its unread replies. Reading them here leaves the thread unread;
// only Mark as read (or opening the thread in Mattermost) marks it read.
function ThreadGroup({thread, use24h, busy, onMarkRead}: {thread: Thread; use24h: boolean; busy: boolean; onMarkRead: () => void}) {
    const entry = postsCache.get(thread.id);
    const replies = entry?.posts || [];
    const shown = replies.slice(-SHOWN_PER_CHANNEL);
    const more = Math.max(thread.unread_replies, replies.length) - shown.length;
    const place = placeName(thread.post.channel_id);
    const open = () => navigate(`/${currentTeamName()}/threads/${thread.id}`);

    return (
        <section
            className='au-group au-group--thread'
            aria-label={`Thread by ${displayName(thread.post.user_id)} in ${place}`}
        >
            <header className='au-group__header'>
                <button
                    type='button'
                    className='au-group__title'
                    onClick={open}
                >
                    {place}
                </button>
                {thread.unread_mentions > 0 && <span className='au-pill au-pill--mention'>{`@${thread.unread_mentions}`}</span>}
                <span className='au-pill'>{`${thread.unread_replies} new ${thread.unread_replies === 1 ? 'reply' : 'replies'}`}</span>
                <span className='au-group__actions'>
                    <button
                        type='button'
                        className='btn btn-sm btn-tertiary'
                        onClick={open}
                    >
                        {'Open'}
                    </button>
                    <button
                        type='button'
                        className='btn btn-sm btn-tertiary'
                        disabled={busy}
                        onClick={onMarkRead}
                    >
                        {'Mark as read'}
                    </button>
                </span>
            </header>
            <ul className='au-messages'>
                <Message
                    post={thread.post}
                    use24h={use24h}
                    root={true}
                />
                {shown.map((p) => (
                    <Message
                        key={p.id}
                        post={p}
                        use24h={use24h}
                    />
                ))}
            </ul>
            {entry?.error && <div className='au-error'>{entry.error}</div>}
            {entry?.loading && !replies.length && <div className='au-muted au-loading'>{'Loading…'}</div>}
            {more > 0 && (
                <button
                    type='button'
                    className='au-more'
                    onClick={open}
                >
                    {`+${more} more — open thread`}
                </button>
            )}
        </section>
    );
}

export default function Panel() {
    const {unreads, unreadThreads, threadMentions, threadsKey, activityKey, done: savedDone} = useSnapshot();
    usePostsCache();
    useActivityCache();
    const use24h = uses24h();

    const [tab, setTab] = useState<Tab>(savedTab);
    const chooseTab = (t: Tab) => {
        setTab(t);
        saveTab(t);
    };

    // Activity loads while the panel is open (its count shows on the tab).
    useEffect(() => {
        activityCache.sync(activityKey);
    }, [activityKey]);
    const doneSig = JSON.stringify(savedDone);
    useEffect(() => {
        activityCache.preferencesChanged();
    }, [doneSig]);
    const activity = activityCache.get();
    const done = activityCache.done(savedDone);
    const activityCount = activity.items.filter((i) => !isDone(i, done)).length;

    // Channels marked read here disappear right away; they come back if they get new messages
    // before Mattermost's own update arrives.
    const [hidden, setHidden] = useState<Record<string, string>>({});
    const visible = unreads.filter((u) => hidden[u.channel.id] !== unreadKey(u));
    const [confirmAll, setConfirmAll] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    const keys = visible.map(unreadKey).join('|');
    useEffect(() => {
        postsCache.sync(visible);
    }, [keys]); // eslint-disable-line react-hooks/exhaustive-deps

    // Threads marked read here disappear right away, like channels.
    const [hiddenThreads, setHiddenThreads] = useState<Record<string, string>>({});
    useEffect(() => {
        threadsCache.sync(currentTeamId(), threadsKey);
    }, [threadsKey]);
    const threadList = threadsCache.list();
    const threads = threadsKey ? threadList.threads.filter((t) => hiddenThreads[t.id] !== threadKey(t)) : [];
    const moreThreads = Math.max(threadList.total - threadList.threads.length, 0); // beyond the list
    const notLoadedYet = threadList.threads.length === 0 && unreadThreads > 0; // loading, or failed
    const showThreads = threadsKey !== '' && (threads.length > 0 || moreThreads > 0 || notLoadedYet);
    const threadCount = notLoadedYet ? unreadThreads : threads.length + moreThreads;

    const markThread = async (t: Thread) => {
        setBusy(true);
        setError('');
        try {
            const lastShown = postsCache.get(t.id)?.posts.slice(-1)[0]?.create_at || 0;
            await markThreadRead(currentUserId(), currentTeamId(), t.id, Math.max(t.last_reply_at, lastShown));
            setHiddenThreads({...hiddenThreads, [t.id]: threadKey(t)});
        } catch (err) {
            setError((err as Error).message);
        } finally {
            setBusy(false);
        }
    };

    const mark = async (list: UnreadChannel[]) => {
        setBusy(true);
        setError('');
        try {
            const ids = list.map((u) => u.channel.id);
            for (let i = 0; i < ids.length; i += 200) {
                await markRead(ids.slice(i, i + 200)); // eslint-disable-line no-await-in-loop
            }
            const next = {...hidden};
            for (const u of list) {
                next[u.channel.id] = unreadKey(u);
            }
            setHidden(next);
            setConfirmAll(false);
        } catch (err) {
            setError((err as Error).message);
        } finally {
            setBusy(false);
        }
    };

    const total = visible.reduce((n, u) => n + u.messages, 0);

    return (
        <div className='au-panel'>
            <div
                className='au-tabs'
                role='tablist'
                aria-label='All unreads'
            >
                <button
                    type='button'
                    role='tab'
                    aria-selected={tab === 'unreads'}
                    onClick={() => chooseTab('unreads')}
                >
                    {'Unreads'}
                </button>
                <button
                    type='button'
                    role='tab'
                    aria-selected={tab === 'activity'}
                    onClick={() => chooseTab('activity')}
                >
                    {'Activity'}
                    {activityCount > 0 && <span className='au-pill'>{activityCount > 99 ? '99+' : activityCount}</span>}
                </button>
            </div>
            {tab === 'activity' ? (
                <Activity
                    items={activity.items}
                    done={done}
                    loading={activity.loading}
                    loaded={activity.loaded}
                    error={activity.error}
                    use24h={use24h}
                    fromPreferences={savedDone}
                />
            ) : (
                <div className='au-unreads-view'>
                    <div className='au-summary'>
                        {visible.length > 0 ? (
                            <span>{`${total} unread ${total === 1 ? 'message' : 'messages'} in ${visible.length} ${visible.length === 1 ? 'channel' : 'channels'}`}</span>
                        ) : (
                            <span className='au-muted'>{'No unread channels'}</span>
                        )}
                        {visible.length > 0 && !confirmAll && (
                            <button
                                type='button'
                                className='btn btn-sm btn-primary'
                                disabled={busy}
                                onClick={() => setConfirmAll(true)}
                            >
                                {'Mark all as read'}
                            </button>
                        )}
                    </div>
                    {confirmAll && (
                        <div
                            className='au-confirm'
                            role='alertdialog'
                            aria-label='Mark all as read'
                        >
                            <span>{`Mark all ${visible.length} channels as read?`}</span>
                            <button
                                type='button'
                                className='btn btn-sm btn-primary'
                                disabled={busy}
                                onClick={() => mark(visible)}
                            >
                                {busy ? 'Marking…' : 'Mark as read'}
                            </button>
                            <button
                                type='button'
                                className='btn btn-sm btn-tertiary'
                                onClick={() => setConfirmAll(false)}
                            >
                                {'Cancel'}
                            </button>
                        </div>
                    )}
                    {error && <div className='au-error'>{error}</div>}
                    {visible.length === 0 && !showThreads && (
                        <div className='au-empty'>
                            <div className='au-empty__emoji'>{'🎉'}</div>
                            <div>{"You're all caught up"}</div>
                        </div>
                    )}
                    {visible.map((u) => (
                        <ChannelGroup
                            key={u.channel.id}
                            unread={u}
                            use24h={use24h}
                            busy={busy}
                            onMarkRead={() => mark([u])}
                        />
                    ))}
                    {showThreads && (
                        <button
                            type='button'
                            className='au-threads'
                            onClick={() => navigate(`/${currentTeamName()}/threads`)}
                        >
                            <span>{`🧵 ${threadCount} unread ${threadCount === 1 ? 'thread' : 'threads'}`}</span>
                            {threadMentions > 0 && <span className='au-pill au-pill--mention'>{`@${threadMentions}`}</span>}
                            <span className='au-muted'>{'Open Threads →'}</span>
                        </button>
                    )}
                    {showThreads && threadList.error && <div className='au-error'>{threadList.error}</div>}
                    {showThreads && threadList.loading && !threads.length && <div className='au-muted au-loading'>{'Loading…'}</div>}
                    {threads.map((t) => (
                        <ThreadGroup
                            key={t.id}
                            thread={t}
                            use24h={use24h}
                            busy={busy}
                            onMarkRead={() => markThread(t)}
                        />
                    ))}
                    {showThreads && moreThreads > 0 && (
                        <button
                            type='button'
                            className='au-more'
                            onClick={() => navigate(`/${currentTeamName()}/threads`)}
                        >
                            {`+${moreThreads} more ${moreThreads === 1 ? 'thread' : 'threads'} — open Threads`}
                        </button>
                    )}
                </div>
            )}
        </div>
    );
}
