import GObject from 'gi://GObject';
import St from 'gi://St';
import GLib from 'gi://GLib';
import Clutter from 'gi://Clutter';

import { Extension } from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import Gio from 'gi://Gio';

import { lookupTimezone, lookupCity } from './iata.js';
import { StationClock, FancyAnalogClock } from './clock.js';
import { fetchTicker, formatPrice, Sparkline } from './stocks.js';
import { lookupTicker, yahooUrl } from './tickers.js';

const SMALL_CLOCK_SIZE = 22;
const HOVER_CLOCK_SIZE = 160;
const SPARKLINE_W = 96;
const SPARKLINE_H = 26;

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
        super._init(0.0, 'StockClock');
        this._settings = settings;
        this._openSettings = openSettings;

        this._container = new St.BoxLayout({
            y_align: Clutter.ActorAlign.CENTER,
            style_class: 'multiclock-container',
        });
        this.add_child(this._container);

        this._textLabel = null;
        this._clocks = [];
        this._hoverActor = null;
        this._hoverFancy = null;
        this._hoverTickId = 0;
        this._hoverTz = null;
    }

    refresh() {
        const now = new Date();
        this._refreshTopBar(now);
        if (this.menu.isOpen)
            this._rebuildMenu(now);
    }

    rebuildAll() {
        this._teardownTopBar();
        const now = new Date();
        this._refreshTopBar(now);
        this._rebuildMenu(now);
    }

    _teardownTopBar() {
        this._hideHover();
        this._container.remove_all_children();
        this._textLabel = null;
        this._clocks = [];
    }

    _refreshTopBar(now) {
        const mode = this._settings.get_string('display-mode');
        if (mode === 'analog') this._renderAnalog(now);
        else this._renderText(now);
    }

    _renderText(now) {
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
        const text = parts.length ? parts.join(separator) : 'StockClock';

        if (this._textLabel) {
            this._textLabel.text = text;
            return;
        }
        this._container.remove_all_children();
        this._clocks = [];
        this._textLabel = new St.Label({
            text,
            y_align: Clutter.ActorAlign.CENTER,
            style_class: 'multiclock-label',
        });
        this._container.add_child(this._textLabel);
    }

    _renderAnalog(now) {
        const showLocal = this._settings.get_boolean('show-local-zone');
        const pinned = this._settings.get_strv('pinned');

        const zones = [];
        if (showLocal) {
            const localTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
            zones.push({ tz: localTz, short: 'LOC', long: 'Local' });
        }
        for (const code of pinned) {
            const z = resolveZone(code, this._settings);
            if (!z.tz) continue;
            const city = lookupCity(z.code);
            const sub = city ? city.city : '';
            zones.push({
                tz: z.tz,
                short: z.label,
                long: sub ? `${z.label} — ${sub}` : z.label,
            });
        }

        if (zones.length === 0) {
            this._teardownTopBar();
            const fallback = new St.Label({
                text: 'StockClock',
                y_align: Clutter.ActorAlign.CENTER,
                style_class: 'multiclock-label',
            });
            this._container.add_child(fallback);
            this._textLabel = fallback;
            return;
        }

        if (this._textLabel || this._clocks.length !== zones.length) {
            this._teardownTopBar();
            this._container.set_style('spacing: 8px;');
            for (let i = 0; i < zones.length; i++) {
                const unit = new St.BoxLayout({
                    vertical: false,
                    y_align: Clutter.ActorAlign.CENTER,
                    reactive: true,
                    track_hover: true,
                    style_class: 'multiclock-analog-unit',
                });
                const label = new St.Label({
                    text: zones[i].short,
                    y_align: Clutter.ActorAlign.CENTER,
                    style_class: 'multiclock-analog-label',
                });
                const clock = new StationClock(SMALL_CLOCK_SIZE);
                unit.add_child(label);
                unit.add_child(clock);
                this._wireHover(unit, zones[i]);
                this._container.add_child(unit);
                this._clocks.push(clock);
            }
        }

        for (let i = 0; i < zones.length; i++) {
            this._clocks[i].setTime(now, zones[i].tz);
            // Keep zone fresh on the clock for hover handler closure.
            this._clocks[i]._zone = zones[i];
        }
    }

    _wireHover(actor, zone) {
        actor._zone = zone;
        actor.connectObject(
            'enter-event', () => {
                this._showHover(actor, actor._zone);
                return Clutter.EVENT_PROPAGATE;
            },
            'leave-event', () => {
                this._hideHover();
                return Clutter.EVENT_PROPAGATE;
            },
            'destroy', () => this._hideHover(),
            actor);
    }

    _showHover(anchor, zone) {
        this._hideHover();

        this._hoverFancy = new FancyAnalogClock(HOVER_CLOCK_SIZE);

        const popover = new St.BoxLayout({
            vertical: true,
            style_class: 'multiclock-hover-popover',
        });
        const title = new St.Label({
            text: zone.long,
            x_align: Clutter.ActorAlign.CENTER,
            style_class: 'multiclock-hover-title',
        });
        const digital = new St.Label({
            text: formatTime(new Date(), zone.tz, this._settings.get_string('format')),
            x_align: Clutter.ActorAlign.CENTER,
            style_class: 'multiclock-hover-digital',
        });
        popover.add_child(this._hoverFancy);
        popover.add_child(title);
        popover.add_child(digital);

        Main.layoutManager.uiGroup.add_child(popover);
        this._hoverActor = popover;
        this._hoverTz = zone.tz;
        this._hoverDigital = digital;

        const [ax, ay] = anchor.get_transformed_position();
        const popoverWidth = HOVER_CLOCK_SIZE + 40;
        popover.set_position(
            Math.round(ax + anchor.get_width() / 2 - popoverWidth / 2),
            Math.round(ay + anchor.get_height() + 8)
        );

        this._hoverFancy.setTime(new Date(), zone.tz);

        this._hoverTickId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 1000, () => {
            if (!this._hoverFancy) return GLib.SOURCE_REMOVE;
            const now = new Date();
            this._hoverFancy.setTime(now, this._hoverTz);
            if (this._hoverDigital) {
                this._hoverDigital.text = formatTime(
                    now, this._hoverTz,
                    this._settings.get_string('format'));
            }
            return GLib.SOURCE_CONTINUE;
        });
    }

    _hideHover() {
        if (this._hoverTickId) {
            GLib.Source.remove(this._hoverTickId);
            this._hoverTickId = 0;
        }
        if (this._hoverActor) {
            this._hoverActor.destroy();
            this._hoverActor = null;
            this._hoverFancy = null;
            this._hoverDigital = null;
            this._hoverTz = null;
        }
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

const StocksIndicator = GObject.registerClass(
class StocksIndicator extends PanelMenu.Button {
    _init(settings) {
        super._init(0.0, 'Multiclock-Stocks');
        this._settings = settings;
        this._cache = new Map();

        this._box = new St.BoxLayout({
            y_align: Clutter.ActorAlign.CENTER,
            style_class: 'multiclock-stocks-box',
        });
        this.add_child(this._box);
        this._priceLabels = new Map();
        this._renderBar();
    }

    _displayLabel(sym) {
        const overrides = this._settings.get_value('ticker-labels').deep_unpack();
        if (overrides[sym]) return overrides[sym];
        if (sym.startsWith('^')) return sym.slice(1);
        // Cleaner default for forex pairs.
        if (sym.endsWith('=X')) return sym.slice(0, -2);
        return sym;
    }

    _renderBar() {
        this._box.remove_all_children();
        this._priceLabels.clear();

        const tickers = this._settings.get_strv('tickers');
        if (!tickers.length) {
            this._box.add_child(new St.Label({
                text: '＄',
                y_align: Clutter.ActorAlign.CENTER,
                style_class: 'multiclock-stocks-empty',
            }));
            return;
        }

        for (const sym of tickers) {
            const label = new St.Label({
                text: `${this._displayLabel(sym)} …`,
                y_align: Clutter.ActorAlign.CENTER,
                style_class: 'multiclock-stock-cell',
            });
            this._box.add_child(label);
            this._priceLabels.set(sym, label);

            const cached = this._cache.get(sym);
            if (cached) this._applyCell(sym, cached);
        }
    }

    _applyCell(sym, data) {
        const label = this._priceLabels.get(sym);
        if (!label) return;
        label.text = `${this._displayLabel(sym)} ${formatPrice(data.price)}`;
        label.remove_style_class_name('stock-up');
        label.remove_style_class_name('stock-down');
        if (this._settings.get_boolean('stocks-colored')) {
            label.add_style_class_name(data.change >= 0 ? 'stock-up' : 'stock-down');
        }
    }

    rebuildAll() {
        this._renderBar();
        this._rebuildMenu();
    }

    async refresh() {
        const all = [
            ...this._settings.get_strv('tickers'),
            ...this._settings.get_strv('tickers-watchlist'),
        ];
        const seen = new Set();
        for (const sym of all) {
            if (seen.has(sym)) continue;
            seen.add(sym);
            try {
                const data = await fetchTicker(sym);
                this._cache.set(sym, data);
                if (this._priceLabels.has(sym)) this._applyCell(sym, data);
                if (this.menu.isOpen) this._rebuildMenu();
            } catch {
                // Silent fail — keep last known value if any.
            }
        }
    }

    _rebuildMenu() {
        this.menu.removeAll();
        const pinned = this._settings.get_strv('tickers');
        const watch = this._settings.get_strv('tickers-watchlist');

        if (!pinned.length && !watch.length) {
            this.menu.addMenuItem(new PopupMenu.PopupMenuItem(
                'No tickers — add some in Settings', { reactive: false }));
            return;
        }

        if (pinned.length) this._addTickerSection(null, pinned);
        if (watch.length) {
            if (pinned.length)
                this.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
            this._addTickerSection('Watchlist', watch);
        }
    }

    _addTickerSection(title, syms) {
        if (title) {
            const header = new PopupMenu.PopupMenuItem(title, { reactive: false });
            header.label.add_style_class_name('multiclock-section-header');
            this.menu.addMenuItem(header);
        }

        const colored = this._settings.get_boolean('stocks-colored');
        for (const sym of syms) {
            const data = this._cache.get(sym);
            const item = new PopupMenu.PopupBaseMenuItem({});
            item.connect('activate', () => this._openYahoo(sym));

            const row = new St.BoxLayout({
                vertical: false, x_expand: true,
                style_class: 'multiclock-menu-row',
            });
            const left = new St.BoxLayout({ vertical: true, x_expand: true });

            const catalog = lookupTicker(sym);
            const displayName = catalog ? catalog.name : sym;
            const topText = `${this._displayLabel(sym)}  ${displayName !== this._displayLabel(sym) ? '— ' + displayName : ''}`.trim();
            left.add_child(new St.Label({
                text: topText,
                style_class: 'multiclock-menu-zone',
            }));

            if (data) {
                const sign = data.change >= 0 ? '+' : '−';
                const absChange = Math.abs(data.change);
                const subtitleClass = colored
                    ? (data.change >= 0
                        ? 'multiclock-menu-subtitle stock-up'
                        : 'multiclock-menu-subtitle stock-down')
                    : 'multiclock-menu-subtitle';
                left.add_child(new St.Label({
                    text: `${formatPrice(data.price)} ${data.currency || ''}` +
                        `  ${sign}${formatPrice(absChange)} (${sign}${Math.abs(data.pct).toFixed(2)}%)`,
                    style_class: subtitleClass,
                }));
            } else {
                left.add_child(new St.Label({
                    text: 'loading…',
                    style_class: 'multiclock-menu-subtitle',
                }));
            }
            row.add_child(left);

            if (data && data.closes.length >= 2) {
                const spark = new Sparkline(SPARKLINE_W, SPARKLINE_H);
                spark.setData(data.closes, data.change >= 0);
                row.add_child(spark);
            }
            item.add_child(row);
            this.menu.addMenuItem(item);
        }
    }

    _openYahoo(sym) {
        try {
            Gio.AppInfo.launch_default_for_uri(yahooUrl(sym), null);
            this.menu.close();
        } catch {
            // ignore — no default browser configured
        }
    }
});

export default class MulticlockExtension extends Extension {
    enable() {
        this._settings = this.getSettings();
        this._mountIndicator();
        this._mountStocksIndicator();

        this._settings.connectObject('changed',
            (_s, key) => {
                if (key === 'position') this._remountIndicator();
                else if (key === 'stocks-position') this._remountStocksIndicator();
                else if (key === 'stocks-refresh-minutes') this._rescheduleStocks();
                else if (key === 'tickers' || key === 'tickers-watchlist'
                         || key === 'ticker-labels' || key === 'stocks-colored') {
                    this._stocks?.rebuildAll();
                    if (key === 'tickers' || key === 'tickers-watchlist')
                        this._stocks?.refresh();
                }
                else this._indicator?.rebuildAll();
            }, this);

        this._scheduleTick();
        this._scheduleStocksTick();
    }

    _mountIndicator() {
        this._indicator = new MultiClockIndicator(
            this._settings,
            () => this.openPreferences());
        const { box, index } = this._resolvePosition();
        Main.panel.addToStatusArea('multiclock', this._indicator, index, box);

        this._indicator.menu.connectObject('open-state-changed',
            (_menu, open) => {
                if (open) this._indicator.rebuildAll();
            }, this._indicator);
        this._indicator.rebuildAll();
    }

    _remountIndicator() {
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

    _mountStocksIndicator() {
        const pos = this._settings.get_string('stocks-position');
        if (pos === 'hidden') return;
        this._stocks = new StocksIndicator(this._settings);
        const { box, index } = this._resolveStocksPosition(pos);
        Main.panel.addToStatusArea('multiclock-stocks', this._stocks, index, box);
        this._stocks.menu.connectObject('open-state-changed',
            (_m, open) => { if (open) this._stocks._rebuildMenu(); }, this._stocks);
    }

    _remountStocksIndicator() {
        this._stocks?.destroy();
        this._stocks = null;
        this._mountStocksIndicator();
    }

    _resolveStocksPosition(pos) {
        switch (pos) {
            case 'center-right': return { box: 'center', index: 1 };
            case 'center-left':  return { box: 'center', index: 0 };
            case 'left':         return { box: 'left',   index: -1 };
            case 'right':
            default:             return { box: 'right',  index: 0 };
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
        if (this._stocksTickId) {
            GLib.Source.remove(this._stocksTickId);
            this._stocksTickId = null;
        }
        this._settings.disconnectObject(this);
        this._indicator?.destroy();
        this._indicator = null;
        this._stocks?.destroy();
        this._stocks = null;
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

    _scheduleStocksTick() {
        // Fire an immediate refresh, then on a periodic timer.
        this._stocks?.refresh();
        this._rescheduleStocks();
    }

    _rescheduleStocks() {
        if (this._stocksTickId) {
            GLib.Source.remove(this._stocksTickId);
            this._stocksTickId = null;
        }
        const minutes = Math.max(1, this._settings.get_int('stocks-refresh-minutes'));
        this._stocksTickId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT,
            minutes * 60, () => {
                this._stocks?.refresh();
                return GLib.SOURCE_CONTINUE;
            });
    }
}
