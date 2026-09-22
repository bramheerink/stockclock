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

// Fetch a daily-bar series for a single ticker. `days` controls the requested
// range (1–7). For sub-week ranges Yahoo returns sparse data with `range=5d`
// (the smallest daily range), which we then truncate client-side.
// Returns a Promise resolving to { symbol, price, prevClose, change, pct,
// closes[], times[] } or rejecting on any error. Callers must catch.
export function fetchTicker(symbol, days = 5) {
    return new Promise((resolve, reject) => {
        // Yahoo's daily endpoint supports range tokens. `5d` returns exactly 5
        // trading days, so anything above that must ask for `1mo` (~20 bars)
        // and get sliced to `days` client-side in parseChart().
        const range = days > 5 ? '1mo' : '5d';
        const url = `${YAHOO_CHART_URL}${encodeURIComponent(symbol)}?range=${range}&interval=1d`;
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
                    resolve(parseChart(symbol, json, days));
                } catch (e) {
                    reject(e);
                }
            });
    });
}

function parseChart(symbol, json, days) {
    const result = json?.chart?.result?.[0];
    if (!result) throw new Error('no result');
    const meta = result.meta || {};
    const ts = result.timestamp || [];
    const closes = result.indicators?.quote?.[0]?.close || [];

    // Filter out null bars (holidays, etc.)
    let series = [];
    for (let i = 0; i < ts.length; i++) {
        const c = closes[i];
        if (c != null && Number.isFinite(c)) series.push({ t: ts[i], c });
    }
    if (!series.length) throw new Error('no series');

    // Trim to the requested number of trailing days.
    const n = Math.max(1, Math.min(7, days | 0 || 5));
    if (series.length > n) series = series.slice(-n);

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

// MiniChart: line chart with prevClose reference, min/max gridlines, area fill,
// and a colored end dot. Caller renders any axis text labels around it.
export const MiniChart = GObject.registerClass(
class MiniChart extends St.DrawingArea {
    _init(width = 200, height = 44) {
        super._init({
            width,
            height,
            y_align: Clutter.ActorAlign.CENTER,
        });
        this._data = null;
        this.connect('repaint', () => this._onRepaint());
    }

    setData(data) {
        this._data = data;
        this.queue_repaint();
    }

    _onRepaint() {
        const cr = this.get_context();
        const [w, h] = this.get_surface_size();
        const data = this._data;
        if (!data || !data.closes || data.closes.length < 2) {
            cr.$dispose();
            return;
        }

        const closes = data.closes;
        const positive = data.change >= 0;
        const prevClose = data.prevClose;

        let min = Infinity, max = -Infinity;
        for (const c of closes) {
            if (c < min) min = c;
            if (c > max) max = c;
        }
        if (Number.isFinite(prevClose)) {
            if (prevClose < min) min = prevClose;
            if (prevClose > max) max = prevClose;
        }
        const range = (max - min) || 1;
        const padX = 3;
        const padY = 3;

        const xStep = (w - 2 * padX) / (closes.length - 1);
        const yFor = (v) => (h - padY) - ((v - min) / range) * (h - 2 * padY);

        // Subtle min/max gridlines.
        cr.setSourceRGBA(1, 1, 1, 0.10);
        cr.setLineWidth(0.6);
        cr.moveTo(padX, padY);     cr.lineTo(w - padX, padY);     cr.stroke();
        cr.moveTo(padX, h - padY); cr.lineTo(w - padX, h - padY); cr.stroke();

        // prevClose reference (dashed) — anchors the "vs. yesterday close" read.
        if (Number.isFinite(prevClose)) {
            const y = yFor(prevClose);
            cr.setSourceRGBA(1, 1, 1, 0.22);
            cr.setLineWidth(0.8);
            cr.setDash([3, 3], 0);
            cr.moveTo(padX, y); cr.lineTo(w - padX, y); cr.stroke();
            cr.setDash([], 0);
        }

        const lineColor = positive ? [0.32, 0.78, 0.42] : [0.90, 0.30, 0.30];

        // Area fill under the line.
        cr.setSourceRGBA(lineColor[0], lineColor[1], lineColor[2], 0.18);
        cr.moveTo(padX, h - padY);
        for (let i = 0; i < closes.length; i++) {
            cr.lineTo(padX + i * xStep, yFor(closes[i]));
        }
        cr.lineTo(padX + (closes.length - 1) * xStep, h - padY);
        cr.closePath();
        cr.fill();

        // Line.
        cr.setSourceRGB(lineColor[0], lineColor[1], lineColor[2]);
        cr.setLineWidth(1.6);
        cr.setLineJoin(1);
        cr.moveTo(padX, yFor(closes[0]));
        for (let i = 1; i < closes.length; i++) {
            cr.lineTo(padX + i * xStep, yFor(closes[i]));
        }
        cr.stroke();

        // End dot.
        const lastX = padX + (closes.length - 1) * xStep;
        const lastY = yFor(closes.at(-1));
        cr.arc(lastX, lastY, 2.2, 0, 2 * Math.PI);
        cr.fill();

        cr.$dispose();
    }
});
