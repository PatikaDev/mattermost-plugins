// Copyright (c) 2026-present Patika. All Rights Reserved.
// See LICENSE for license information.

import React from 'react';

// With a label, the icon names its button for screen readers: Mattermost renders app-bar
// items as an unlabeled role="button" around the plugin's icon.
export function ClockIcon({size = 18, label}: {size?: number; label?: string}) {
    return (
        <svg
            width={size}
            height={size}
            viewBox='0 0 24 24'
            fill='none'
            stroke='currentColor'
            strokeWidth='2'
            strokeLinecap='round'
            strokeLinejoin='round'
            {...(label ? {role: 'img', 'aria-label': label} : {'aria-hidden': 'true'})}
        >
            <circle
                cx='12'
                cy='12'
                r='9'
            />
            <path d='M12 7v5l3 2'/>
        </svg>
    );
}

// The Scheduled messages app bar icon: a full-colour clock with a send badge (the message box
// button keeps the outline ClockIcon).
export function ScheduledAppIcon({label}: {label: string}) {
    return (
        <svg
            width={20}
            height={20}
            viewBox='0 0 24 24'
            role='img'
            aria-label={label}
        >
            <circle
                cx='11'
                cy='11.5'
                r='9'
                fill='#3B82F6'
            />
            <circle
                cx='11'
                cy='11.5'
                r='6.6'
                fill='#fff'
            />
            <path
                d='M11 7.6v4.1l2.8 1.8'
                fill='none'
                stroke='#1E293B'
                strokeWidth='1.8'
                strokeLinecap='round'
                strokeLinejoin='round'
            />
            <circle
                cx='18.4'
                cy='18.2'
                r='4.6'
                fill='#F43F5E'
                stroke='#fff'
                strokeWidth='1.4'
            />
            <path
                d='M16.1 18.1l4.6-2.2-1.6 4.6-1-1.5z'
                fill='#fff'
                stroke='#fff'
                strokeWidth='0.6'
                strokeLinejoin='round'
            />
        </svg>
    );
}
