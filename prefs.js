import Adw from 'gi://Adw';
import Gtk from 'gi://Gtk';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';

import { ExtensionPreferences } from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import { CITIES, lookupCity, lookupTimezone, searchCities, POPULAR_CODES } from './iata.js';
import { lookupTicker, searchTickers, POPULAR_TICKERS } from './tickers.js';

function variantFromDict(dict) {
    return new GLib.Variant('a{ss}', dict);
}

function getDict(settings, key) {
    return settings.get_value(key).deep_unpack();
}

function setDict(settings, key, dict) {
    settings.set_value(key, variantFromDict(dict));
}

export default class MulticlockPrefs extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();
        window.set_default_size(760, 760);
        window.set_search_enabled(false);

        const page = new Adw.PreferencesPage({
            title: 'Multiclock',
            icon_name: 'preferences-system-time-symbolic',
        });
        window.add(page);

        this._pinnedGroup = new Adw.PreferencesGroup({
            title: 'Pinned',
            description: 'Always visible in the top bar, left to right.',
        });
        this._watchlistGroup = new Adw.PreferencesGroup({
            title: 'Watchlist',
            description: 'Shown only when you open the dropdown.',
        });
        const addGroup = this._buildAddGroup(settings, window);
        const displayGroup = this._buildDisplayGroup(settings);

        this._pinnedTickerGroup = new Adw.PreferencesGroup({
            title: 'Stocks — pinned',
            description: 'Always visible in the top-bar Stocks indicator.',
        });
        this._watchTickerGroup = new Adw.PreferencesGroup({
            title: 'Stocks — watchlist',
            description: 'Shown only when you open the Stocks dropdown.',
        });
        const addStocksGroup = this._buildAddStocksGroup(settings, window);
        const stocksDisplayGroup = this._buildStocksDisplayGroup(settings);

        page.add(this._pinnedGroup);
        page.add(this._watchlistGroup);
        page.add(addGroup);
        page.add(displayGroup);
        page.add(this._pinnedTickerGroup);
        page.add(this._watchTickerGroup);
        page.add(addStocksGroup);
        page.add(stocksDisplayGroup);

        this._pinnedRows = [];
        this._watchlistRows = [];
        this._pinnedTickerRows = [];
        this._watchTickerRows = [];

        const rebuild = () => {
            this._rebuildZoneGroup(this._pinnedGroup, this._pinnedRows, 'pinned', settings);
            this._rebuildZoneGroup(this._watchlistGroup, this._watchlistRows, 'watchlist', settings);
        };

        const rebuildStocks = () => {
            this._rebuildTickerGroup(this._pinnedTickerGroup, this._pinnedTickerRows, 'tickers', settings);
            this._rebuildTickerGroup(this._watchTickerGroup, this._watchTickerRows, 'tickers-watchlist', settings);
        };

        rebuild();
        rebuildStocks();

        const ids = [
            settings.connect('changed::pinned', rebuild),
            settings.connect('changed::watchlist', rebuild),
            settings.connect('changed::labels', rebuild),
            settings.connect('changed::tz-overrides', rebuild),
            settings.connect('changed::tickers', rebuildStocks),
            settings.connect('changed::tickers-watchlist', rebuildStocks),
            settings.connect('changed::ticker-labels', rebuildStocks),
        ];
        window.connect('close-request', () => {
            for (const id of ids) settings.disconnect(id);
        });
    }

    _rebuildZoneGroup(group, rowRefs, key, settings) {
        for (const row of rowRefs) group.remove(row);
        rowRefs.length = 0;

        const codes = settings.get_strv(key);
        if (codes.length === 0) {
            const empty = new Adw.ActionRow({
                title: '(empty)',
                subtitle: key === 'pinned'
                    ? 'Add zones using the search below.'
                    : 'Zones here appear only in the dropdown.',
            });
            empty.add_css_class('dim-label');
            group.add(empty);
            rowRefs.push(empty);
            return;
        }

        codes.forEach((code, idx) => {
            const row = this._buildZoneRow(code, idx, key, settings, codes.length);
            group.add(row);
            rowRefs.push(row);
        });
    }

    _buildZoneRow(code, index, key, settings, total) {
        const upper = code.toUpperCase();
        const labels = getDict(settings, 'labels');
        const overrides = getDict(settings, 'tz-overrides');
        const customLabel = labels[upper];
        const city = lookupCity(upper);
        const tz = overrides[upper] || (city ? city.tz : null);

        const title = customLabel ? `${customLabel}  (${upper})` : upper;
        let subtitle;
        if (city) {
            subtitle = `${city.city}, ${city.country} — ${tz}`;
        } else if (tz) {
            subtitle = `${tz} (override)`;
        } else {
            subtitle = 'Unknown code — set a timezone override below';
        }

        const row = new Adw.ActionRow({ title, subtitle });

        const upBtn = new Gtk.Button({
            icon_name: 'go-up-symbolic',
            valign: Gtk.Align.CENTER,
            tooltip_text: 'Move up',
            sensitive: index > 0,
        });
        upBtn.add_css_class('flat');
        upBtn.connect('clicked', () => this._moveZone(key, index, -1, settings));
        row.add_suffix(upBtn);

        const downBtn = new Gtk.Button({
            icon_name: 'go-down-symbolic',
            valign: Gtk.Align.CENTER,
            tooltip_text: 'Move down',
            sensitive: index < total - 1,
        });
        downBtn.add_css_class('flat');
        downBtn.connect('clicked', () => this._moveZone(key, index, 1, settings));
        row.add_suffix(downBtn);

        const otherKey = key === 'pinned' ? 'watchlist' : 'pinned';
        const swapBtn = new Gtk.Button({
            icon_name: key === 'pinned' ? 'view-pin-symbolic' : 'starred-symbolic',
            valign: Gtk.Align.CENTER,
            tooltip_text: key === 'pinned'
                ? 'Move to watchlist (hide from top bar)'
                : 'Pin to top bar',
        });
        swapBtn.add_css_class('flat');
        swapBtn.connect('clicked', () => this._moveBetween(upper, key, otherKey, settings));
        row.add_suffix(swapBtn);

        const editBtn = new Gtk.Button({
            icon_name: 'document-edit-symbolic',
            valign: Gtk.Align.CENTER,
            tooltip_text: 'Edit label or timezone',
        });
        editBtn.add_css_class('flat');
        editBtn.connect('clicked', () => this._editZone(upper, settings, row.get_root()));
        row.add_suffix(editBtn);

        const rmBtn = new Gtk.Button({
            icon_name: 'user-trash-symbolic',
            valign: Gtk.Align.CENTER,
            tooltip_text: 'Remove',
        });
        rmBtn.add_css_class('flat');
        rmBtn.connect('clicked', () => this._removeZone(upper, key, settings));
        row.add_suffix(rmBtn);

        return row;
    }

    _moveZone(key, index, delta, settings) {
        const arr = settings.get_strv(key);
        const target = index + delta;
        if (target < 0 || target >= arr.length) return;
        const [item] = arr.splice(index, 1);
        arr.splice(target, 0, item);
        settings.set_strv(key, arr);
    }

    _moveBetween(code, fromKey, toKey, settings) {
        const from = settings.get_strv(fromKey).filter(c => c !== code);
        const to = settings.get_strv(toKey).slice();
        if (!to.includes(code)) to.push(code);
        settings.set_strv(fromKey, from);
        settings.set_strv(toKey, to);
    }

    _removeZone(code, key, settings) {
        settings.set_strv(key, settings.get_strv(key).filter(c => c !== code));
        // Only clean overrides if not present in the other list either
        const stillUsed = settings.get_strv('pinned').includes(code)
            || settings.get_strv('watchlist').includes(code);
        if (!stillUsed) {
            const labels = getDict(settings, 'labels');
            if (code in labels) { delete labels[code]; setDict(settings, 'labels', labels); }
            const tz = getDict(settings, 'tz-overrides');
            if (code in tz) { delete tz[code]; setDict(settings, 'tz-overrides', tz); }
        }
    }

    _editZone(code, settings, parentWindow) {
        const dialog = new Adw.Window({
            transient_for: parentWindow,
            modal: true,
            default_width: 480,
            default_height: 280,
            title: `Edit ${code}`,
        });

        const header = new Adw.HeaderBar();
        header.set_show_end_title_buttons(true);

        const cancelBtn = new Gtk.Button({ label: 'Cancel' });
        cancelBtn.connect('clicked', () => dialog.close());
        header.pack_start(cancelBtn);

        const saveBtn = new Gtk.Button({ label: 'Save' });
        saveBtn.add_css_class('suggested-action');
        header.pack_end(saveBtn);

        const page = new Adw.PreferencesPage();
        const group = new Adw.PreferencesGroup();

        const labels = getDict(settings, 'labels');
        const overrides = getDict(settings, 'tz-overrides');
        const city = lookupCity(code);

        const labelRow = new Adw.EntryRow({ title: 'Display label' });
        labelRow.set_text(labels[code] || '');
        group.add(labelRow);

        const tzRow = new Adw.EntryRow({ title: 'Timezone override (IANA)' });
        tzRow.set_text(overrides[code] || '');
        const placeholder = city ? city.tz : 'e.g. America/New_York';
        tzRow.set_tooltip_text(`Default: ${placeholder}`);
        group.add(tzRow);

        page.add(group);

        const view = new Adw.ToolbarView();
        view.add_top_bar(header);
        view.set_content(page);
        dialog.set_content(view);

        const save = () => {
            const newLabel = labelRow.get_text().trim();
            const newTz = tzRow.get_text().trim();
            const labelsNow = getDict(settings, 'labels');
            const tzNow = getDict(settings, 'tz-overrides');
            if (newLabel) labelsNow[code] = newLabel;
            else delete labelsNow[code];
            if (newTz) tzNow[code] = newTz;
            else delete tzNow[code];
            setDict(settings, 'labels', labelsNow);
            setDict(settings, 'tz-overrides', tzNow);
            dialog.close();
        };
        saveBtn.connect('clicked', save);

        const escController = new Gtk.EventControllerKey();
        escController.connect('key-pressed', (_c, keyval) => {
            if (keyval === 0xff1b /* Escape */) { dialog.close(); return true; }
            return false;
        });
        dialog.add_controller(escController);

        dialog.present();
    }

    _buildAddGroup(settings, parentWindow) {
        const group = new Adw.PreferencesGroup({
            title: 'Add a zone',
            description: 'Search by IATA code (AMS), city (Amsterdam), or country.',
        });

        const searchRow = new Adw.EntryRow({ title: 'Search' });
        searchRow.set_show_apply_button(false);
        group.add(searchRow);

        // Suggestion rows (built dynamically). Limit to keep the panel compact.
        const suggestionRows = [];
        const clearSuggestions = () => {
            for (const r of suggestionRows) group.remove(r);
            suggestionRows.length = 0;
        };

        const renderSuggestions = (matches) => {
            clearSuggestions();
            for (const c of matches.slice(0, 8)) {
                const row = new Adw.ActionRow({
                    title: `${c.code} — ${c.city}`,
                    subtitle: `${c.country} · ${c.tz}`,
                });
                const pinBtn = new Gtk.Button({
                    label: 'Pin',
                    valign: Gtk.Align.CENTER,
                });
                pinBtn.add_css_class('flat');
                pinBtn.connect('clicked', () => {
                    this._addZone(c.code, 'pinned', settings);
                    searchRow.set_text('');
                    clearSuggestions();
                });
                const watchBtn = new Gtk.Button({
                    label: 'Watchlist',
                    valign: Gtk.Align.CENTER,
                });
                watchBtn.add_css_class('flat');
                watchBtn.connect('clicked', () => {
                    this._addZone(c.code, 'watchlist', settings);
                    searchRow.set_text('');
                    clearSuggestions();
                });
                row.add_suffix(watchBtn);
                row.add_suffix(pinBtn);
                group.add(row);
                suggestionRows.push(row);
            }
        };

        searchRow.connect('changed', () => {
            const q = searchRow.get_text().trim();
            if (q.length < 1) { clearSuggestions(); return; }
            renderSuggestions(searchCities(q, 8));
        });
        searchRow.connect('entry-activated', () => {
            const q = searchRow.get_text().trim();
            if (!q) return;
            const matches = searchCities(q, 1);
            if (matches.length === 1) {
                this._addZone(matches[0].code, 'pinned', settings);
                searchRow.set_text('');
                clearSuggestions();
            }
        });

        // Popular: wrapping FlowBox of pill buttons inside its own row.
        const popularRow = new Adw.PreferencesRow({ activatable: false });
        const popularFlow = new Gtk.FlowBox({
            selection_mode: Gtk.SelectionMode.NONE,
            homogeneous: false,
            column_spacing: 6,
            row_spacing: 6,
            margin_top: 8,
            margin_bottom: 8,
            margin_start: 12,
            margin_end: 12,
            max_children_per_line: 32,
        });
        for (const code of POPULAR_CODES) {
            const btn = new Gtk.Button({ label: code });
            btn.add_css_class('pill');
            btn.connect('clicked', () => this._addZone(code, 'pinned', settings));
            popularFlow.append(btn);
        }
        popularRow.set_child(popularFlow);
        group.add(popularRow);

        // Custom code row (for codes not in DB)
        const customRow = new Adw.EntryRow({ title: 'Custom code (no DB match)' });
        customRow.set_show_apply_button(true);
        customRow.set_tooltip_text('Add a code not in the built-in database. Set its timezone via Edit afterwards.');
        customRow.connect('apply', () => {
            const code = customRow.get_text().trim().toUpperCase();
            if (!code) return;
            this._addZone(code, 'watchlist', settings);
            customRow.set_text('');
        });
        group.add(customRow);

        return group;
    }

    _addZone(code, key, settings) {
        const upper = code.toUpperCase();
        const arr = settings.get_strv(key);
        if (arr.includes(upper)) return;
        // Also remove from the other list to avoid duplicates
        const otherKey = key === 'pinned' ? 'watchlist' : 'pinned';
        const other = settings.get_strv(otherKey).filter(c => c !== upper);
        settings.set_strv(otherKey, other);
        arr.push(upper);
        settings.set_strv(key, arr);
    }

    _buildDisplayGroup(settings) {
        const group = new Adw.PreferencesGroup({ title: 'Display' });

        const modeModel = new Gtk.StringList();
        modeModel.append('Text — HH:MM per zone');
        modeModel.append('Analog — station-style clocks');
        const modeRow = new Adw.ComboRow({
            title: 'Top-bar display',
            subtitle: 'Analog: IATA label + small station clock per zone (no seconds). Hover for a large face with a red second hand.',
            model: modeModel,
        });
        modeRow.set_selected(settings.get_string('display-mode') === 'analog' ? 1 : 0);
        modeRow.connect('notify::selected', () => {
            settings.set_string('display-mode',
                modeRow.get_selected() === 1 ? 'analog' : 'text');
        });
        group.add(modeRow);

        const formatModel = new Gtk.StringList();
        formatModel.append('24-hour (14:32)');
        formatModel.append('12-hour compact (2:32p)');
        const formatRow = new Adw.ComboRow({
            title: 'Time format',
            model: formatModel,
        });
        formatRow.set_selected(settings.get_string('format') === '12h' ? 1 : 0);
        formatRow.connect('notify::selected', () => {
            settings.set_string('format', formatRow.get_selected() === 1 ? '12h' : '24h');
        });
        group.add(formatRow);

        const sepRow = new Adw.EntryRow({ title: 'Top-bar separator' });
        sepRow.set_text(settings.get_string('separator'));
        sepRow.set_show_apply_button(true);
        sepRow.connect('apply', () => settings.set_string('separator', sepRow.get_text()));
        group.add(sepRow);

        const localRow = new Adw.SwitchRow({
            title: 'Also show local zone in top bar',
            subtitle: "GNOME's own clock already shows local time — enable only to duplicate it.",
        });
        localRow.set_active(settings.get_boolean('show-local-zone'));
        localRow.connect('notify::active', () => {
            settings.set_boolean('show-local-zone', localRow.get_active());
        });
        group.add(localRow);

        const positions = ['center-right', 'center-left', 'left', 'right'];
        const positionModel = new Gtk.StringList();
        positionModel.append('Center — right of GNOME clock');
        positionModel.append('Center — left of GNOME clock');
        positionModel.append('Left edge');
        positionModel.append('Right edge');
        const positionRow = new Adw.ComboRow({
            title: 'Position in top bar',
            model: positionModel,
        });
        positionRow.set_selected(Math.max(0, positions.indexOf(settings.get_string('position'))));
        positionRow.connect('notify::selected', () => {
            settings.set_string('position', positions[positionRow.get_selected()]);
        });
        group.add(positionRow);

        return group;
    }

    _rebuildTickerGroup(group, rowRefs, key, settings) {
        for (const row of rowRefs) group.remove(row);
        rowRefs.length = 0;

        const syms = settings.get_strv(key);
        if (syms.length === 0) {
            const empty = new Adw.ActionRow({
                title: '(empty)',
                subtitle: key === 'tickers'
                    ? 'Add tickers using the search below.'
                    : 'Tickers here appear only in the dropdown.',
            });
            empty.add_css_class('dim-label');
            group.add(empty);
            rowRefs.push(empty);
            return;
        }

        syms.forEach((sym, idx) => {
            const row = this._buildTickerRow(sym, idx, key, settings, syms.length);
            group.add(row);
            rowRefs.push(row);
        });
    }

    _buildTickerRow(sym, index, key, settings, total) {
        const upper = sym.toUpperCase();
        const labels = getDict(settings, 'ticker-labels');
        const customLabel = labels[upper];
        const catalog = lookupTicker(upper);

        const title = customLabel ? `${customLabel}  (${upper})` : upper;
        let subtitle;
        if (catalog) subtitle = `${catalog.name} — ${catalog.subcategory}`;
        else subtitle = 'Custom ticker — Yahoo Finance';

        const row = new Adw.ActionRow({ title, subtitle });

        const upBtn = new Gtk.Button({
            icon_name: 'go-up-symbolic',
            valign: Gtk.Align.CENTER,
            sensitive: index > 0,
        });
        upBtn.add_css_class('flat');
        upBtn.connect('clicked', () => this._moveTicker(key, index, -1, settings));
        row.add_suffix(upBtn);

        const downBtn = new Gtk.Button({
            icon_name: 'go-down-symbolic',
            valign: Gtk.Align.CENTER,
            sensitive: index < total - 1,
        });
        downBtn.add_css_class('flat');
        downBtn.connect('clicked', () => this._moveTicker(key, index, 1, settings));
        row.add_suffix(downBtn);

        const otherKey = key === 'tickers' ? 'tickers-watchlist' : 'tickers';
        const swapBtn = new Gtk.Button({
            icon_name: key === 'tickers' ? 'view-pin-symbolic' : 'starred-symbolic',
            valign: Gtk.Align.CENTER,
            tooltip_text: key === 'tickers'
                ? 'Move to watchlist (hide from top bar)'
                : 'Pin to top bar',
        });
        swapBtn.add_css_class('flat');
        swapBtn.connect('clicked', () => this._moveTickerBetween(upper, key, otherKey, settings));
        row.add_suffix(swapBtn);

        const editBtn = new Gtk.Button({
            icon_name: 'document-edit-symbolic',
            valign: Gtk.Align.CENTER,
            tooltip_text: 'Edit display label',
        });
        editBtn.add_css_class('flat');
        editBtn.connect('clicked', () => this._editTicker(upper, settings, row.get_root()));
        row.add_suffix(editBtn);

        const rmBtn = new Gtk.Button({
            icon_name: 'user-trash-symbolic',
            valign: Gtk.Align.CENTER,
        });
        rmBtn.add_css_class('flat');
        rmBtn.connect('clicked', () => this._removeTicker(upper, key, settings));
        row.add_suffix(rmBtn);

        return row;
    }

    _moveTicker(key, index, delta, settings) {
        const arr = settings.get_strv(key);
        const target = index + delta;
        if (target < 0 || target >= arr.length) return;
        const [item] = arr.splice(index, 1);
        arr.splice(target, 0, item);
        settings.set_strv(key, arr);
    }

    _moveTickerBetween(sym, fromKey, toKey, settings) {
        const from = settings.get_strv(fromKey).filter(c => c !== sym);
        const to = settings.get_strv(toKey).slice();
        if (!to.includes(sym)) to.push(sym);
        settings.set_strv(fromKey, from);
        settings.set_strv(toKey, to);
    }

    _removeTicker(sym, key, settings) {
        settings.set_strv(key, settings.get_strv(key).filter(c => c !== sym));
        const stillUsed = settings.get_strv('tickers').includes(sym)
            || settings.get_strv('tickers-watchlist').includes(sym);
        if (!stillUsed) {
            const labels = getDict(settings, 'ticker-labels');
            if (sym in labels) { delete labels[sym]; setDict(settings, 'ticker-labels', labels); }
        }
    }

    _editTicker(sym, settings, parentWindow) {
        const dialog = new Adw.Window({
            transient_for: parentWindow,
            modal: true,
            default_width: 460,
            default_height: 220,
            title: `Edit ${sym}`,
        });
        const header = new Adw.HeaderBar();
        header.set_show_end_title_buttons(true);
        const cancelBtn = new Gtk.Button({ label: 'Cancel' });
        cancelBtn.connect('clicked', () => dialog.close());
        header.pack_start(cancelBtn);
        const saveBtn = new Gtk.Button({ label: 'Save' });
        saveBtn.add_css_class('suggested-action');
        header.pack_end(saveBtn);

        const page = new Adw.PreferencesPage();
        const group = new Adw.PreferencesGroup();
        const labels = getDict(settings, 'ticker-labels');
        const labelRow = new Adw.EntryRow({ title: 'Display label' });
        labelRow.set_text(labels[sym] || '');
        const catalog = lookupTicker(sym);
        labelRow.set_tooltip_text(catalog
            ? `Default: ${sym.startsWith('^') ? sym.slice(1) : sym} (${catalog.name})`
            : `Default: ${sym}`);
        group.add(labelRow);
        page.add(group);

        const view = new Adw.ToolbarView();
        view.add_top_bar(header);
        view.set_content(page);
        dialog.set_content(view);

        saveBtn.connect('clicked', () => {
            const newLabel = labelRow.get_text().trim();
            const ls = getDict(settings, 'ticker-labels');
            if (newLabel) ls[sym] = newLabel; else delete ls[sym];
            setDict(settings, 'ticker-labels', ls);
            dialog.close();
        });

        const escCtl = new Gtk.EventControllerKey();
        escCtl.connect('key-pressed', (_c, kv) => {
            if (kv === 0xff1b) { dialog.close(); return true; }
            return false;
        });
        dialog.add_controller(escCtl);
        dialog.present();
    }

    _buildAddStocksGroup(settings, parentWindow) {
        const group = new Adw.PreferencesGroup({
            title: 'Add a ticker',
            description: 'Search the built-in catalog of indexes, forex, crypto, commodities, and major stocks — or paste any Yahoo Finance symbol.',
        });

        const searchRow = new Adw.EntryRow({ title: 'Search (symbol, name, or category)' });
        group.add(searchRow);

        const suggestionRows = [];
        const clearSuggestions = () => {
            for (const r of suggestionRows) group.remove(r);
            suggestionRows.length = 0;
        };

        const renderSuggestions = (matches) => {
            clearSuggestions();
            for (const t of matches.slice(0, 8)) {
                const row = new Adw.ActionRow({
                    title: `${t.code} — ${t.name}`,
                    subtitle: `${t.category} · ${t.subcategory}`,
                });
                const pinBtn = new Gtk.Button({ label: 'Pin', valign: Gtk.Align.CENTER });
                pinBtn.add_css_class('flat');
                pinBtn.connect('clicked', () => {
                    this._addTicker(t.code, 'tickers', settings);
                    searchRow.set_text('');
                    clearSuggestions();
                });
                const watchBtn = new Gtk.Button({ label: 'Watchlist', valign: Gtk.Align.CENTER });
                watchBtn.add_css_class('flat');
                watchBtn.connect('clicked', () => {
                    this._addTicker(t.code, 'tickers-watchlist', settings);
                    searchRow.set_text('');
                    clearSuggestions();
                });
                row.add_suffix(watchBtn);
                row.add_suffix(pinBtn);
                group.add(row);
                suggestionRows.push(row);
            }
        };

        searchRow.connect('changed', () => {
            const q = searchRow.get_text().trim();
            if (q.length < 1) { clearSuggestions(); return; }
            renderSuggestions(searchTickers(q, 8));
        });
        searchRow.connect('entry-activated', () => {
            const q = searchRow.get_text().trim();
            if (!q) return;
            const matches = searchTickers(q, 1);
            if (matches.length === 1) {
                this._addTicker(matches[0].code, 'tickers', settings);
                searchRow.set_text('');
                clearSuggestions();
            }
        });

        const popularRow = new Adw.PreferencesRow({ activatable: false });
        const popularFlow = new Gtk.FlowBox({
            selection_mode: Gtk.SelectionMode.NONE,
            homogeneous: false,
            column_spacing: 6, row_spacing: 6,
            margin_top: 8, margin_bottom: 8,
            margin_start: 12, margin_end: 12,
            max_children_per_line: 32,
        });
        for (const sym of POPULAR_TICKERS) {
            const btn = new Gtk.Button({ label: sym });
            btn.add_css_class('pill');
            btn.connect('clicked', () => this._addTicker(sym, 'tickers', settings));
            popularFlow.append(btn);
        }
        popularRow.set_child(popularFlow);
        group.add(popularRow);

        const customRow = new Adw.EntryRow({
            title: 'Custom Yahoo symbol (not in catalog)',
        });
        customRow.set_show_apply_button(true);
        customRow.set_tooltip_text(
            'Add any Yahoo Finance ticker. Test it on finance.yahoo.com first.');
        customRow.connect('apply', () => {
            const sym = customRow.get_text().trim().toUpperCase();
            if (!sym) return;
            this._addTicker(sym, 'tickers-watchlist', settings);
            customRow.set_text('');
        });
        group.add(customRow);

        return group;
    }

    _addTicker(sym, key, settings) {
        const upper = sym.toUpperCase();
        const arr = settings.get_strv(key);
        if (arr.includes(upper)) return;
        const otherKey = key === 'tickers' ? 'tickers-watchlist' : 'tickers';
        const other = settings.get_strv(otherKey).filter(c => c !== upper);
        settings.set_strv(otherKey, other);
        arr.push(upper);
        settings.set_strv(key, arr);
    }

    _buildStocksDisplayGroup(settings) {
        const group = new Adw.PreferencesGroup({ title: 'Stocks display' });

        const coloredRow = new Adw.SwitchRow({
            title: 'Colorize prices by direction',
            subtitle: 'Green when up, red when down. Off uses the default text color.',
        });
        coloredRow.set_active(settings.get_boolean('stocks-colored'));
        coloredRow.connect('notify::active', () => {
            settings.set_boolean('stocks-colored', coloredRow.get_active());
        });
        group.add(coloredRow);

        const refreshAdj = new Gtk.Adjustment({
            lower: 1, upper: 120, step_increment: 1, page_increment: 5,
            value: settings.get_int('stocks-refresh-minutes'),
        });
        const refreshRow = new Adw.SpinRow({
            title: 'Refresh interval',
            subtitle: 'Minutes between price updates (Yahoo data is ~15 min delayed anyway).',
            adjustment: refreshAdj,
        });
        refreshRow.connect('notify::value', () => {
            settings.set_int('stocks-refresh-minutes', refreshRow.get_value());
        });
        group.add(refreshRow);

        const chartDaysAdj = new Gtk.Adjustment({
            lower: 1, upper: 7, step_increment: 1, page_increment: 1,
            value: settings.get_int('chart-days'),
        });
        const chartDaysRow = new Adw.SpinRow({
            title: 'Chart range (days)',
            subtitle: 'How many trailing trading days the mini-chart in the dropdown shows (1–7).',
            adjustment: chartDaysAdj,
        });
        chartDaysRow.connect('notify::value', () => {
            settings.set_int('chart-days', chartDaysRow.get_value());
        });
        group.add(chartDaysRow);

        const positions = ['right', 'center-right', 'center-left', 'left', 'hidden'];
        const positionModel = new Gtk.StringList();
        positionModel.append('Right edge');
        positionModel.append('Center — right of GNOME clock');
        positionModel.append('Center — left of GNOME clock');
        positionModel.append('Left edge');
        positionModel.append('Hidden');
        const positionRow = new Adw.ComboRow({
            title: 'Stocks position in top bar',
            model: positionModel,
        });
        positionRow.set_selected(Math.max(0,
            positions.indexOf(settings.get_string('stocks-position'))));
        positionRow.connect('notify::selected', () => {
            settings.set_string('stocks-position',
                positions[positionRow.get_selected()]);
        });
        group.add(positionRow);

        return group;
    }
}
