// Copyright (c) 2026-present Patika. All Rights Reserved.
// See LICENSE for license information.

import React from 'react';

type IconProps = {size?: number; label?: string; children: React.ReactNode};

// With a label, the icon names its button for screen readers: Mattermost renders app-bar
// items as an unlabeled role="button" around the plugin's icon.
function Icon({size = 18, label, children}: IconProps) {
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
            {children}
        </svg>
    );
}

export const PlusIcon = ({size}: {size?: number}) => (
    <Icon size={size}>
        <circle
            cx='12'
            cy='12'
            r='9'
        />
        <path d='M12 8v8M8 12h8'/>
    </Icon>
);

export const PollIcon = ({size}: {size?: number}) => (
    <Icon size={size}>
        <path d='M5 20V10M12 20V4M19 20v-7'/>
    </Icon>
);

export const TodoIcon = ({size}: {size?: number}) => (
    <Icon size={size}>
        <rect
            x='4'
            y='4'
            width='16'
            height='16'
            rx='3'
        />
        <path d='M8.5 12.5l2.5 2.5 4.5-5'/>
    </Icon>
);

export const BellIcon = ({size, label}: {size?: number; label?: string}) => (
    <Icon
        size={size}
        label={label}
    >
        <path d='M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z'/>
        <path d='M10 20a2 2 0 0 0 4 0'/>
    </Icon>
);

// The Reminders app bar icon: a full-colour bell (menus keep the outline BellIcon).
export const RemindersAppIcon = ({label}: {label: string}) => (
    <svg
        width={20}
        height={20}
        viewBox='0 0 24 24'
        role='img'
        aria-label={label}
    >
        <path
            d='M3.3 8.6a8.4 8.4 0 0 1 2.4-4.4M20.7 8.6a8.4 8.4 0 0 0-2.4-4.4'
            fill='none'
            stroke='#4C8DF6'
            strokeWidth='1.7'
            strokeLinecap='round'
        />
        <path
            d='M9.8 19.2a2.2 2.2 0 0 0 4.4 0z'
            fill='#E8590C'
        />
        <path
            d='M12 2.8a1.3 1.3 0 0 1 1.3 1.3v.6A6 6 0 0 1 18 10.6v4.3l1.6 2.2a.8.8 0 0 1-.65 1.3H5.05a.8.8 0 0 1-.65-1.3L6 14.9v-4.3a6 6 0 0 1 4.7-5.9v-.6A1.3 1.3 0 0 1 12 2.8z'
            fill='#FFB300'
        />
        <path
            d='M8.4 11a3.7 3.7 0 0 1 2.3-3.4'
            fill='none'
            stroke='#fff'
            strokeWidth='1.4'
            strokeLinecap='round'
            opacity='0.75'
        />
    </svg>
);
