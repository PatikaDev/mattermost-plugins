// Copyright (c) 2026-present Patika. All Rights Reserved.
// See LICENSE for license information.

import React from 'react';

import {useSnapshot} from '../state';

// The app bar icon (a full-colour inbox, like the Google Meet logo next to it), with the number of unread channels (mention colours when someone mentioned
// you, like the sidebar's badges).
// Mattermost styles every <span> inside an app-bar icon as a 24px white disc (for image icons)
// and clips the icon box to 24×24, so this uses a <div> and keeps the badge inside the box.
// The label names the button for screen readers: Mattermost renders app-bar items as an
// unlabeled role="button" around the plugin's icon.
export default function AppBarIcon() {
    const {unreads} = useSnapshot();
    const count = unreads.length;
    const mentioned = unreads.some((u) => u.mentions > 0);
    return (
        <div className='au-appbar'>
            <svg
                width={20}
                height={20}
                viewBox='0 0 24 24'
                role='img'
                aria-label={count ? `All unreads, ${count} unread channels` : 'All unreads'}
            >
                <rect
                    x='6.5'
                    y='2'
                    width='11'
                    height='9'
                    rx='1.8'
                    fill='#34A853'
                />
                <rect
                    x='4.5'
                    y='5'
                    width='15'
                    height='9'
                    rx='1.8'
                    fill='#FBBC04'
                />
                <path
                    d='M7.5 8.2h9M7.5 10.8h6'
                    stroke='#fff'
                    strokeWidth='1.5'
                    strokeLinecap='round'
                    opacity='0.9'
                />
                <path
                    d='M2.5 13h5.2l1.6 2.6h5.4l1.6-2.6h5.2v5.5a2.5 2.5 0 0 1-2.5 2.5H5a2.5 2.5 0 0 1-2.5-2.5z'
                    fill='#1A73E8'
                />
            </svg>
            {count > 0 && (
                <b
                    className={`au-appbar__badge${mentioned ? ' au-appbar__badge--mention' : ''}`}
                    aria-hidden='true'
                >
                    {count > 99 ? '99+' : count}
                </b>
            )}
        </div>
    );
}
