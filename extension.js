import GObject from 'gi://GObject';
import St from 'gi://St';
import GLib from 'gi://GLib';
import Clutter from 'gi://Clutter';

import { Extension } from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import { lookupTimezone, lookupCity } from './iata.js';

function resolveZone(code, settings) {
    const upper = code.toUpperCase();
    const labels = settings.get_value('labels').deep_unpack();
    const overrides = settings.get_value('tz-overrides').deep_unpack();
    const label = labels[upper] || upper;
    const tz = overrides[upper] || lookupTimezone(upper);
    return { code: upper, label, tz };
}

function formatTime(date, tz, format) {
    if (!tz) return '?';
    try {
        if (format === '24h') {
            return date.toLocaleString('en-US', {
                timeZone: tz, hour12: false,
                hour: '2-digit', minute: '2-digit',
            });
        }
        const s = date.toLocaleString('en-US', {
            timeZone: tz, hour12: true,
            hour: 'numeric', minute: '2-digit',
        });
        return s.replace(/\s*AM$/i, 'a').replace(/\s*PM$/i, 'p');
    } catch {
        return '?';
    }
}

function formatDate(date, tz) {
    try {
        return date.toLocaleDateString('en-US', {
            timeZone: tz,
            weekday: 'short', month: 'short', day: 'numeric',
        });
    } catch {
        return '';
    }
}

function getUtcOffset(date, tz) {
    try {
        const fmt = new Intl.DateTimeFormat('en-US', {
            timeZone: tz, timeZoneName: 'shortOffset',
        });
        const parts = fmt.formatToParts(date);
        const tzPart = parts.find(p => p.type === 'timeZoneName')?.value || '';
        const offset = tzPart.replace(/^GMT/, '') || '±0';
        return `UTC${offset}`;
    } catch {
        return '';
    }
}

const MultiClockIndicator = GObject.registerClass(
class MultiClockIndicator extends PanelMenu.Button {
    _init(settings, openSettings) {
        super._init(0.0, 'Multiclock');
        this._settings = settings;
        this._openSettings = openSettings;

        this._label = new St.Label({
            text: '…',
            y_align: Clutter.ActorAlign.CENTER,
            style_class: 'multiclock-label',
        });
        this.add_child(this._label);
    }

    refresh() {
        const now = new Date();
        this._refreshTopBar(now);
        if (this.menu.isOpen)
            this._rebuildMenu(now);
    }

    rebuildAll() {
        const now = new Date();
        this._refreshTopBar(now);
        this._rebuildMenu(now);
    }

    _refreshTopBar(now) {
        const format = this._settings.get_string('format');
        const separator = this._settings.get_string('separator');
        const showLocal = this._settings.get_boolean('show-local-zone');
        const pinned = this._settings.get_strv('pinned');

        const parts = [];
        if (showLocal) {
            const localTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
            parts.push(`LOC ${formatTime(now, localTz, format)}`);
        }
        for (const code of pinned) {
            const z = resolveZone(code, this._settings);
            if (!z.tz) continue;
            parts.push(`${z.label} ${formatTime(now, z.tz, format)}`);
        }
        this._label.text = parts.length ? parts.join(separator) : 'Multiclock';
    }

    _rebuildMenu(now) {
        this.menu.removeAll();
        const format = this._settings.get_string('format');
        const watchlist = this._settings.get_strv('watchlist');

        if (watchlist.length) {
            this._addSection(null, watchlist, now, format);
        } else {
            const empty = new PopupMenu.PopupMenuItem(
                'Watchlist is empty — add zones in Settings',
                { reactive: false });
            this.menu.addMenuItem(empty);
        }

        this.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
        const settingsItem = new PopupMenu.PopupMenuItem('Settings…');
        settingsItem.connect('activate', () => this._openSettings());
        this.menu.addMenuItem(settingsItem);
    }

    _addSection(title, codes, now, format) {
        if (title) {
            const header = new PopupMenu.PopupMenuItem(title, { reactive: false });
            header.label.add_style_class_name('multiclock-section-header');
            this.menu.addMenuItem(header);
        }

        for (const code of codes) {
            const z = resolveZone(code, this._settings);
            if (!z.tz) {
                const item = new PopupMenu.PopupMenuItem(
                    `${z.label}  (unknown — set timezone in Settings)`,
                    { reactive: false });
                this.menu.addMenuItem(item);
                continue;
            }
            const timeStr = formatTime(now, z.tz, format);
            const dateStr = formatDate(now, z.tz);
            const offset = getUtcOffset(now, z.tz);
            const city = lookupCity(z.code);
            const subtitle = city ? city.city : '';

            const item = new PopupMenu.PopupBaseMenuItem({ reactive: false });
            const box = new St.BoxLayout({
                vertical: false, x_expand: true,
                style_class: 'multiclock-menu-row',
            });
            const left = new St.BoxLayout({ vertical: true, x_expand: true });
            left.add_child(new St.Label({
                text: `${z.label}  ${timeStr}`,
                style_class: 'multiclock-menu-zone',
            }));
            if (subtitle) {
                left.add_child(new St.Label({
                    text: subtitle,
                    style_class: 'multiclock-menu-subtitle',
                }));
            }
            const right = new St.Label({
                text: `${dateStr}  ${offset}`,
                style_class: 'multiclock-menu-meta',
                y_align: Clutter.ActorAlign.CENTER,
            });
            box.add_child(left);
            box.add_child(right);
            item.add_child(box);
            this.menu.addMenuItem(item);
        }
    }
});

export default class MulticlockExtension extends Extension {
    enable() {
        this._settings = this.getSettings();
        this._mountIndicator();

        this._settingsChangedId = this._settings.connect('changed',
            (_s, key) => {
                if (key === 'position') this._remountIndicator();
                else this._indicator?.rebuildAll();
            });

        this._scheduleTick();
    }

    _mountIndicator() {
        this._indicator = new MultiClockIndicator(
            this._settings,
            () => this.openPreferences());
        const { box, index } = this._resolvePosition();
        Main.panel.addToStatusArea('multiclock', this._indicator, index, box);

        this._menuOpenedId = this._indicator.menu.connect('open-state-changed',
            (_menu, open) => {
                if (open) this._indicator.rebuildAll();
            });
        this._indicator.rebuildAll();
    }

    _remountIndicator() {
        if (this._menuOpenedId && this._indicator) {
            this._indicator.menu.disconnect(this._menuOpenedId);
            this._menuOpenedId = null;
        }
        this._indicator?.destroy();
        this._indicator = null;
        this._mountIndicator();
    }

    _resolvePosition() {
        const pos = this._settings.get_string('position');
        switch (pos) {
            case 'center-left': return { box: 'center', index: 0 };
            case 'left':        return { box: 'left',   index: -1 };
            case 'right':       return { box: 'right',  index: 0 };
            case 'center-right':
            default:            return { box: 'center', index: 1 };
        }
    }

    disable() {
        if (this._initialTickId) {
            GLib.Source.remove(this._initialTickId);
            this._initialTickId = null;
        }
        if (this._tickId) {
            GLib.Source.remove(this._tickId);
            this._tickId = null;
        }
        if (this._settingsChangedId) {
            this._settings.disconnect(this._settingsChangedId);
            this._settingsChangedId = null;
        }
        if (this._menuOpenedId && this._indicator) {
            this._indicator.menu.disconnect(this._menuOpenedId);
            this._menuOpenedId = null;
        }
        this._indicator?.destroy();
        this._indicator = null;
        this._settings = null;
    }

    _scheduleTick() {
        const now = new Date();
        const ms = (60 - now.getSeconds()) * 1000 - now.getMilliseconds();
        this._initialTickId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => {
            this._initialTickId = null;
            this._indicator?.refresh();
            this._tickId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 60, () => {
                this._indicator?.refresh();
                return GLib.SOURCE_CONTINUE;
            });
            return GLib.SOURCE_REMOVE;
        });
    }
}
