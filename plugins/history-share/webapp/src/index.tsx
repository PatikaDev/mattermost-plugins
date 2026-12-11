// Copyright (c) 2026-present Patika. All Rights Reserved.
// See LICENSE for license information.

import manifest from 'manifest';
import React from 'react';
import type {Store} from 'redux';

import type {PluginRegistry} from 'types/mattermost-webapp';

import Root from './components/root';
import {start} from './controller';

import './styles.css';

export default class Plugin {
    // Mattermost can call initialize twice on the same instance when a plugin is enabled again
    // while its code is still loading; watching twice would offer everything twice.
    private initialized = false;
    private stop: (() => void) | null = null;

    public uninitialize() {
        this.initialized = false;
        this.stop?.();
        this.stop = null;
    }

    public async initialize(registry: PluginRegistry, store: Store<any>) {
        if (this.initialized) {
            return;
        }
        this.initialized = true;
        registry.registerRootComponent(() => <Root store={store}/>);
        this.stop = start(store);
    }
}

declare global {
    interface Window {
        registerPlugin(pluginId: string, plugin: Plugin): void;
    }
}

window.registerPlugin(manifest.id, new Plugin());
