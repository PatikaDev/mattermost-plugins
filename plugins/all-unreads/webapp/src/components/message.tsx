// Copyright (c) 2026-present Patika. All Rights Reserved.
// See LICENSE for license information.

// One message as the panel shows it: avatar, name, time and the rendered text.

import React from 'react';

import {avatarUrl} from '../api';
import {postsCache} from '../posts_cache';
import type {Post} from '../unreads';

export function when(ts: number, use24h: boolean): string {
    const d = new Date(ts);
    const today = new Date().toDateString() === d.toDateString();
    const time = new Intl.DateTimeFormat(undefined, {hour: '2-digit', minute: '2-digit', hourCycle: use24h ? 'h23' : 'h12'}).format(d);
    return today ? time : `${new Intl.DateTimeFormat(undefined, {weekday: 'short', day: 'numeric', month: 'short'}).format(d)} ${time}`;
}

export function displayName(userId: string): string {
    const u = postsCache.user(userId);
    if (!u) {
        return 'Someone';
    }
    const full = [u.first_name, u.last_name].filter(Boolean).join(' ');
    return full || u.nickname || u.username;
}

// The message as Mattermost renders it (mentions, emoji, links, formatting) when the host
// exposes its renderer to plugins, plain text otherwise.
export function MessageText({post}: {post: Post}) {
    if (!post.message && post.file_ids?.length) {
        return <div className='au-text au-muted'>{'📎 Attachment'}</div>;
    }
    const utils = window.PostUtils;
    if (utils?.formatText && utils.messageHtmlToComponent) {
        try {
            return <div className='au-text'>{utils.messageHtmlToComponent(utils.formatText(post.message, {atMentions: true, mentionHighlight: true}))}</div>;
        } catch {
            // Fall through to plain text.
        }
    }
    return <div className='au-text au-text--plain'>{post.message}</div>;
}

export function Message({post, use24h, root = false}: {post: Post; use24h: boolean; root?: boolean}) {
    const user = postsCache.user(post.user_id);
    return (
        <li className={root ? 'au-message au-message--root' : 'au-message'}>
            <img
                className='au-avatar'
                src={avatarUrl(user || {id: post.user_id})}
                alt=''
            />
            <div className='au-message__body'>
                <div className='au-message__meta'>
                    <strong>{displayName(post.user_id)}</strong>
                    <span className='au-muted'>{when(post.create_at, use24h)}</span>
                </div>
                <MessageText post={post}/>
            </div>
        </li>
    );
}
