// Copyright (c) 2026-present Patika. All Rights Reserved.
// See LICENSE for license information.

// The Activity tab: mentions, followed threads and direct messages from the last 30 days.
// Opening an item doesn't remove it; it stays in "Not done" until you press Done.

import React, {useState} from 'react';

import {Message} from './message';

import {isDone, shownPosts, ACTIVITY_DAYS, type ActivityItem} from '../activity';
import {activityCache} from '../activity_cache';
import {currentTeamName, navigate, placeName} from '../state';

const SHOWN_PER_ITEM = 3;

const KIND_LABEL: Record<ActivityItem['kind'], string> = {
    mention: '@ Mention',
    thread: '🧵 Thread',
    direct: '💬 Message',
};

// Opens the item where it lives: a thread in the Threads view (on the right), anything else
// at the message itself.
function openItem(item: ActivityItem, firstShownId?: string) {
    const team = currentTeamName();
    if (item.kind === 'thread' && item.root) {
        navigate(`/${team}/threads/${item.root.id}`);
        return;
    }
    navigate(`/${team}/pl/${firstShownId || item.posts[item.posts.length - 1].id}`);
}

type CardProps = {item: ActivityItem; done: Record<string, number>; onlyNew: boolean; use24h: boolean; busy: boolean; onDone: () => void; onUndo: () => void};

function ActivityCard({item, done, onlyNew, use24h, busy, onDone, onUndo}: CardProps) {
    const finished = isDone(item, done);
    const posts = shownPosts(item, done, onlyNew && !finished, SHOWN_PER_ITEM);
    const place = placeName(item.channelId);
    return (
        <section
            className={finished ? 'au-group au-activity au-activity--done' : 'au-group au-activity'}
            aria-label={`${KIND_LABEL[item.kind].replace(/^\S+ /, '')} in ${place}`}
        >
            <header className='au-group__header'>
                <span className='au-pill'>{KIND_LABEL[item.kind]}</span>
                <button
                    type='button'
                    className='au-group__title'
                    onClick={() => openItem(item, posts[0]?.id)}
                >
                    {place}
                </button>
                {item.mentioned && item.kind !== 'mention' && <span className='au-pill au-pill--mention'>{'@'}</span>}
                <span className='au-group__actions'>
                    <button
                        type='button'
                        className='btn btn-sm btn-tertiary'
                        onClick={() => openItem(item, posts[0]?.id)}
                    >
                        {'Open'}
                    </button>
                    {finished ? (
                        <button
                            type='button'
                            className='btn btn-sm btn-tertiary'
                            disabled={busy}
                            onClick={onUndo}
                        >
                            {'Undo done'}
                        </button>
                    ) : (
                        <button
                            type='button'
                            className='btn btn-sm btn-tertiary'
                            disabled={busy}
                            onClick={onDone}
                        >
                            {'Done'}
                        </button>
                    )}
                </span>
            </header>
            <ul className='au-messages'>
                {item.root && (
                    <Message
                        post={item.root}
                        use24h={use24h}
                        root={true}
                    />
                )}
                {posts.map((p) => (
                    <Message
                        key={p.id}
                        post={p}
                        use24h={use24h}
                    />
                ))}
            </ul>
        </section>
    );
}

type Props = {items: ActivityItem[]; done: Record<string, number>; loading: boolean; loaded: boolean; error: string; use24h: boolean; fromPreferences: Record<string, number>};

export default function Activity({items, done, loading, loaded, error, use24h, fromPreferences}: Props) {
    const [showAll, setShowAll] = useState(false);
    const [confirmAll, setConfirmAll] = useState(false);
    const [busy, setBusy] = useState(false);
    const [actionError, setActionError] = useState('');

    const notDone = items.filter((i) => !isDone(i, done));
    const shown = showAll ? items : notDone;

    const run = async (action: () => Promise<void>) => {
        setBusy(true);
        setActionError('');
        try {
            await action();
            setConfirmAll(false);
        } catch (err) {
            setActionError((err as Error).message);
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className='au-activity-view'>
            <div className='au-summary'>
                <span
                    className='au-segmented'
                    role='group'
                    aria-label='Show'
                >
                    <button
                        type='button'
                        aria-pressed={!showAll}
                        onClick={() => setShowAll(false)}
                    >
                        {`Not done (${notDone.length})`}
                    </button>
                    <button
                        type='button'
                        aria-pressed={showAll}
                        onClick={() => setShowAll(true)}
                    >
                        {'All'}
                    </button>
                </span>
                {notDone.length > 0 && !confirmAll && (
                    <button
                        type='button'
                        className='btn btn-sm btn-primary'
                        disabled={busy}
                        onClick={() => setConfirmAll(true)}
                    >
                        {'Mark all done'}
                    </button>
                )}
            </div>
            {confirmAll && (
                <div
                    className='au-confirm'
                    role='alertdialog'
                    aria-label='Mark all done'
                >
                    <span>{`Mark all ${notDone.length} as done?`}</span>
                    <button
                        type='button'
                        className='btn btn-sm btn-primary'
                        disabled={busy}
                        onClick={() => run(() => activityCache.markDone(notDone, fromPreferences))}
                    >
                        {busy ? 'Saving…' : 'Mark done'}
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
            {(actionError || error) && <div className='au-error'>{actionError || error}</div>}
            {!loaded && loading && <div className='au-muted au-loading'>{'Loading…'}</div>}
            {loaded && shown.length === 0 && (
                <div className='au-empty'>
                    <div className='au-empty__emoji'>{showAll ? '📭' : '✅'}</div>
                    <div>{showAll ? `No activity in the last ${ACTIVITY_DAYS} days` : 'Nothing left to do'}</div>
                </div>
            )}
            {shown.map((item) => (
                <ActivityCard
                    key={item.key}
                    item={item}
                    done={done}
                    onlyNew={!showAll}
                    use24h={use24h}
                    busy={busy}
                    onDone={() => run(() => activityCache.markDone([item], fromPreferences))}
                    onUndo={() => run(() => activityCache.undo(item))}
                />
            ))}
            {loaded && (
                <div className='au-muted au-footnote'>
                    {`Mentions, threads you follow and direct messages from the last ${ACTIVITY_DAYS} days. Opening one keeps it here until you mark it done.`}
                </div>
            )}
        </div>
    );
}
