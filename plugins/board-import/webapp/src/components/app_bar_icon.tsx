// Copyright (c) 2026-present Patika. All Rights Reserved.
// See LICENSE for license information.

import React from 'react';

// The app bar icon: a full-colour board with a download badge. The label names the button for
// screen readers (Mattermost renders app bar items as an unlabeled button around the icon).
export default function AppBarIcon({label}: {label: string}) {
    return (
        <svg
            width={20}
            height={20}
            viewBox='0 0 24 24'
            role='img'
            aria-label={label}
        >
            <rect
                x='2'
                y='5'
                width='17'
                height='16.5'
                rx='3'
                fill='#6366F1'
            />
            <rect
                x='4.4'
                y='8'
                width='3.6'
                height='10.8'
                rx='1.1'
                fill='#FDE047'
            />
            <rect
                x='9.2'
                y='8'
                width='3.6'
                height='7.2'
                rx='1.1'
                fill='#F9A8D4'
            />
            <rect
                x='14'
                y='12.6'
                width='2.8'
                height='6.2'
                rx='1.1'
                fill='#67E8F9'
            />
            <circle
                cx='18.6'
                cy='6'
                r='4.6'
                fill='#22C55E'
                stroke='#fff'
                strokeWidth='1.4'
            />
            <path
                d='M18.6 3.6v4.4M16.7 6.4l1.9 1.9 1.9-1.9'
                fill='none'
                stroke='#fff'
                strokeWidth='1.6'
                strokeLinecap='round'
                strokeLinejoin='round'
            />
        </svg>
    );
}
