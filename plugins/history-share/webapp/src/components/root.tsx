// Copyright (c) 2026-present Patika. All Rights Reserved.
// See LICENSE for license information.

import React, {useEffect, useState} from 'react';
import ReactDOM from 'react-dom';
import type {Store} from 'redux';

import type {User} from '../api';
import {closeDialog, currentChannelId, dismiss, myId, names, openDialog, share, shortName, suggestedName, useController, type Offer} from '../controller';
import {addedUserIds} from '../logic';

declare global {
    interface Window {
        WebappUtils?: {browserHistory?: {push: (path: string) => void}};
    }
}

function navigate(path: string) {
    if (window.WebappUtils?.browserHistory) {
        window.WebappUtils.browserHistory.push(path);
    } else {
        window.location.assign((window.basename || '') + path);
    }
}

// "Sude", "Sude and Beyza", "Sude, Beyza and Ali".
function list(ids: string[], users: Record<string, User>) {
    const names = ids.map((id) => (users[id] ? shortName(users[id]) : '…'));
    return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names.join('');
}

function useUsers(offer: Offer | null): Record<string, User> {
    const [users, setUsers] = useState<Record<string, User>>({});
    useEffect(() => {
        if (offer) {
            names(offer.newMembers).then(setUsers).catch(() => undefined);
        }
    }, [offer?.newId]); // eslint-disable-line react-hooks/exhaustive-deps
    return users;
}

function useChannelId(store: Store<any>): string {
    const [id, setId] = useState(currentChannelId);
    useEffect(() => store.subscribe(() => setId(currentChannelId())), [store]);
    return id;
}

function ShareDialog({offer, users}: {offer: Offer; users: Record<string, User>}) {
    const [displayName, setDisplayName] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const added = addedUserIds(offer.oldMembers, offer.newMembers);
    const others = offer.oldMembers.filter((id) => !added.includes(id) && id !== myId());
    const ready = Object.keys(users).length > 0;

    useEffect(() => {
        if (ready && !displayName) {
            setDisplayName(suggestedName(offer, users));
        }
    }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps

    // Capture phase: Mattermost's own handlers (the message box's, for one) can stop Escape
    // before it bubbles up to the document, and they shouldn't act on it while the dialog is open.
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                e.stopPropagation();
                if (!busy) {
                    closeDialog();
                }
            }
        };
        document.addEventListener('keydown', onKey, true);
        return () => document.removeEventListener('keydown', onKey, true);
    }, [busy]);

    const submit = async () => {
        setBusy(true);
        setError('');
        try {
            navigate(await share(offer, displayName.trim()));
        } catch (err) {
            setError((err as Error).message);
            setBusy(false);
        }
    };

    return ReactDOM.createPortal((
        <div
            className='hs-overlay'
            onMouseDown={(e) => e.target === e.currentTarget && !busy && closeDialog()}
        >
            <form
                className='hs-dialog'
                role='dialog'
                aria-modal='true'
                aria-labelledby='hs-dialog-title'
                onSubmit={(e) => {
                    e.preventDefault();
                    if (!busy && displayName.trim()) {
                        submit();
                    }
                }}
            >
                <h2 id='hs-dialog-title'>{'Include conversation history?'}</h2>
                <p>
                    <strong>{list(added, users)}</strong>
                    {` can't see your earlier messages with ${list(others, users)}.`}
                </p>
                <p className='hs-muted'>
                    {'Including history turns that group message into a private channel with everyone in it, so everyone sees the whole conversation. A channel can’t be turned back into a group message.'}
                </p>
                <label className='hs-field'>
                    <span className='hs-field__label'>{'Channel name'}</span>
                    <input
                        autoFocus={true}
                        value={displayName}
                        maxLength={64}
                        disabled={busy}
                        onChange={(e) => setDisplayName(e.target.value)}
                    />
                </label>
                {error && <p className='hs-error'>{error}</p>}
                <div className='hs-dialog__actions'>
                    <button
                        type='button'
                        className='btn btn-tertiary'
                        disabled={busy}
                        onClick={dismiss}
                    >
                        {'Keep it new'}
                    </button>
                    <button
                        type='submit'
                        className='btn btn-primary'
                        disabled={busy || !displayName.trim()}
                    >
                        {busy ? 'Including…' : 'Include history'}
                    </button>
                </div>
            </form>
        </div>
    ), document.body);
}

function Bar({offer, users}: {offer: Offer; users: Record<string, User>}) {
    const added = addedUserIds(offer.oldMembers, offer.newMembers);
    return (
        <div
            className='hs-bar'
            role='region'
            aria-label='Earlier conversation'
        >
            <span>
                {'This group continued an earlier conversation. '}
                <strong>{list(added, users)}</strong>
                {' can’t see it.'}
            </span>
            <button
                type='button'
                className='btn btn-sm btn-primary'
                onClick={openDialog}
            >
                {'Share history…'}
            </button>
            <button
                type='button'
                className='btn btn-sm btn-tertiary'
                onClick={dismiss}
            >
                {'Dismiss'}
            </button>
        </div>
    );
}

export default function Root({store}: {store: Store<any>}) {
    const {offer, dialogOpen} = useController();
    const channelId = useChannelId(store);
    const users = useUsers(offer);
    if (!offer) {
        return null;
    }
    if (dialogOpen) {
        return (
            <ShareDialog
                offer={offer}
                users={users}
            />
        );
    }
    return channelId === offer.newId ? (
        <Bar
            offer={offer}
            users={users}
        />
    ) : null;
}
