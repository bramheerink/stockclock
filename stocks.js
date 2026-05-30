import GObject from 'gi://GObject';
import GLib from 'gi://GLib';
import Soup from 'gi://Soup?version=3.0';
import St from 'gi://St';
import Clutter from 'gi://Clutter';

const YAHOO_CHART_URL = 'https://query1.finance.yahoo.com/v8/finance/chart/';

let _session = null;
function session() {
    if (!_session) {
        _session = new Soup.Session({
            user_agent: 'Mozilla/5.0 (Multiclock GNOME extension)',
            timeout: 15,
        });
    }
    return _session;
}

// Fetch a 5-day daily-bar series for a single ticker. Returns a Promise
// resolving to { symbol, price, prevClose, change, pct, closes[], times[] }
// or rejecting on any error. Callers must catch.
export function fetchTicker(symbol) {
    return new Promise((resolve, reject) => {
        const url = `${YAHOO_CHART_URL}${encodeURIComponent(symbol)}?range=5d&interval=1d`;
        const message = Soup.Message.new('GET', url);
        if (!message) { reject(new Error('bad url')); return; }
        message.request_headers.append('Accept', 'application/json');

        session().send_and_read_async(message, GLib.PRIORITY_DEFAULT, null,
            (sess, result) => {
                try {
                    const bytes = sess.send_and_read_finish(result);
                    if (message.status_code !== 200)
                        throw new Error(`HTTP ${message.status_code}`);
                    const decoder = new TextDecoder('utf-8');
                    const json = JSON.parse(decoder.decode(bytes.get_data()));
                    resolve(parseChart(symbol, json));
                } catch (e) {
                    reject(e);
                }
            });
    });
}

function parseChart(symbol, json) {
    const result = json?.chart?.result?.[0];
    if (!result) throw new Error('no result');
    const meta = result.meta || {};
    const ts = result.timestamp || [];
    const closes = result.indicators?.quote?.[0]?.close || [];

    // Filter out null bars (holidays, etc.)
    const series = [];
    for (let i = 0; i < ts.length; i++) {
        const c = closes[i];
        if (c != null && Number.isFinite(c)) series.push({ t: ts[i], c });
    }
    if (!series.length) throw new Error('no series');

    const price = Number.isFinite(meta.regularMarketPrice)
        ? meta.regularMarketPrice
        : series.at(-1).c;
    const prevClose = Number.isFinite(meta.chartPreviousClose)
        ? meta.chartPreviousClose
        : (series.length > 1 ? series[0].c : price);
    const change = price - prevClose;
    const pct = prevClose ? (change / prevClose) * 100 : 0;

    return {
        symbol,
        price,
        prevClose,
        change,
        pct,
        currency: meta.currency || '',
        closes: series.map(s => s.c),
        times: series.map(s => s.t),
    };
}

export function formatPrice(value) {
    if (!Number.isFinite(value)) return '—';
    if (Math.abs(value) >= 1000) return value.toFixed(0);
    if (Math.abs(value) >= 100) return value.toFixed(1);
    return value.toFixed(2);
}

// Sparkline: tiny line chart, last N closes. Colored by overall change.
export const Sparkline = GObject.registerClass(
class Sparkline extends St.DrawingArea {
    _init(width = 80, height = 24) {
        super._init({
            width,
            height,
            y_align: Clutter.ActorAlign.CENTER,
        });
        this._closes = [];
        this._positive = true;
        this.connect('repaint', () => this._onRepaint());
    }

    setData(closes, positive) {
        this._closes = closes || [];
        this._positive = !!positive;
        this.queue_repaint();
    }

    _onRepaint() {
        const cr = this.get_context();
        const [w, h] = this.get_surface_size();
        const closes = this._closes;
        if (closes.length < 2) { cr.$dispose(); return; }

        let min = Infinity, max = -Infinity;
        for (const c of closes) { if (c < min) min = c; if (c > max) max = c; }
        const range = (max - min) || 1;
        const pad = 2;

        const xStep = (w - 2 * pad) / (closes.length - 1);
        const yFor = (v) => (h - pad) - ((v - min) / range) * (h - 2 * pad);

        if (this._positive) cr.setSourceRGB(0.32, 0.78, 0.42);
        else cr.setSourceRGB(0.90, 0.30, 0.30);

        cr.setLineWidth(1.5);
        cr.setLineJoin(1);
        cr.moveTo(pad, yFor(closes[0]));
        for (let i = 1; i < closes.length; i++) {
            cr.lineTo(pad + i * xStep, yFor(closes[i]));
        }
        cr.stroke();

        cr.$dispose();
    }
});
