import GObject from 'gi://GObject';
import St from 'gi://St';
import Clutter from 'gi://Clutter';

function getTimeParts(date, tz) {
    try {
        const parts = new Intl.DateTimeFormat('en-US', {
            timeZone: tz, hour12: false,
            hour: '2-digit', minute: '2-digit', second: '2-digit',
        }).formatToParts(date);
        return {
            h: parseInt(parts.find(p => p.type === 'hour').value, 10),
            m: parseInt(parts.find(p => p.type === 'minute').value, 10),
            s: parseInt(parts.find(p => p.type === 'second').value, 10),
        };
    } catch {
        return { h: 0, m: 0, s: 0 };
    }
}

export const StationClock = GObject.registerClass(
class StationClock extends St.DrawingArea {
    _init(size = 22) {
        super._init({
            width: size,
            height: size,
            y_align: Clutter.ActorAlign.CENTER,
            reactive: true,
            track_hover: true,
            style_class: 'multiclock-station',
        });
        this._h = 0; this._m = 0;
        this.connect('repaint', () => this._onRepaint());
    }

    setTime(date, tz) {
        const t = getTimeParts(date, tz);
        this._h = t.h % 12;
        this._m = t.m;
        this.queue_repaint();
    }

    _onRepaint() {
        const cr = this.get_context();
        const [w, h] = this.get_surface_size();
        const node = this.get_theme_node();
        const fg = node.get_foreground_color();
        const r = Math.min(w, h) / 2 - 1;
        const cx = w / 2, cy = h / 2;

        cr.setSourceRGBA(fg.red / 255, fg.green / 255, fg.blue / 255, fg.alpha / 255);

        cr.setLineWidth(1);
        cr.arc(cx, cy, r, 0, 2 * Math.PI);
        cr.stroke();

        for (let i = 0; i < 12; i++) {
            const a = i / 12 * 2 * Math.PI - Math.PI / 2;
            const major = (i % 3 === 0);
            const inner = r * (major ? 0.66 : 0.80);
            const outer = r * 0.92;
            cr.setLineWidth(major ? 1.6 : 0.9);
            cr.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
            cr.lineTo(cx + Math.cos(a) * outer, cy + Math.sin(a) * outer);
            cr.stroke();
        }

        const ha = ((this._h + this._m / 60) / 12) * 2 * Math.PI - Math.PI / 2;
        cr.setLineWidth(2);
        cr.moveTo(cx, cy);
        cr.lineTo(cx + Math.cos(ha) * r * 0.5, cy + Math.sin(ha) * r * 0.5);
        cr.stroke();

        const ma = (this._m / 60) * 2 * Math.PI - Math.PI / 2;
        cr.setLineWidth(1.4);
        cr.moveTo(cx, cy);
        cr.lineTo(cx + Math.cos(ma) * r * 0.85, cy + Math.sin(ma) * r * 0.85);
        cr.stroke();

        cr.arc(cx, cy, 1.4, 0, 2 * Math.PI);
        cr.fill();

        cr.$dispose();
    }
});

// Mondaine-inspired clock for the hover popover. Redraws 1 Hz only while shown.
export const FancyAnalogClock = GObject.registerClass(
class FancyAnalogClock extends St.DrawingArea {
    _init(size = 160) {
        super._init({ width: size, height: size });
        this._h = 0; this._m = 0; this._s = 0;
        this.connect('repaint', () => this._onRepaint());
    }

    setTime(date, tz) {
        const t = getTimeParts(date, tz);
        this._h = t.h % 12;
        this._m = t.m;
        this._s = t.s;
        this.queue_repaint();
    }

    _onRepaint() {
        const cr = this.get_context();
        const [w, h] = this.get_surface_size();
        const r = Math.min(w, h) / 2 - 4;
        const cx = w / 2, cy = h / 2;

        cr.setSourceRGB(1, 1, 1);
        cr.arc(cx, cy, r, 0, 2 * Math.PI);
        cr.fill();

        cr.setSourceRGB(0, 0, 0);
        cr.setLineWidth(1.5);
        cr.arc(cx, cy, r, 0, 2 * Math.PI);
        cr.stroke();

        for (let i = 0; i < 60; i++) {
            const a = i / 60 * 2 * Math.PI - Math.PI / 2;
            const isHour = (i % 5 === 0);
            if (isHour) {
                cr.setLineWidth(r * 0.05);
                const inner = r * 0.78, outer = r * 0.96;
                cr.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
                cr.lineTo(cx + Math.cos(a) * outer, cy + Math.sin(a) * outer);
                cr.stroke();
            } else {
                cr.arc(cx + Math.cos(a) * r * 0.87,
                       cy + Math.sin(a) * r * 0.87,
                       r * 0.014, 0, 2 * Math.PI);
                cr.fill();
            }
        }

        const ha = ((this._h + this._m / 60) / 12) * 2 * Math.PI - Math.PI / 2;
        cr.setLineWidth(r * 0.085);
        cr.setLineCap(1);
        cr.moveTo(cx - Math.cos(ha) * r * 0.05, cy - Math.sin(ha) * r * 0.05);
        cr.lineTo(cx + Math.cos(ha) * r * 0.55, cy + Math.sin(ha) * r * 0.55);
        cr.stroke();

        const ma = ((this._m + this._s / 60) / 60) * 2 * Math.PI - Math.PI / 2;
        cr.setLineWidth(r * 0.06);
        cr.moveTo(cx - Math.cos(ma) * r * 0.05, cy - Math.sin(ma) * r * 0.05);
        cr.lineTo(cx + Math.cos(ma) * r * 0.85, cy + Math.sin(ma) * r * 0.85);
        cr.stroke();

        const sa = (this._s / 60) * 2 * Math.PI - Math.PI / 2;
        cr.setSourceRGB(0.85, 0.12, 0.16);
        cr.setLineWidth(r * 0.025);
        cr.moveTo(cx - Math.cos(sa) * r * 0.12, cy - Math.sin(sa) * r * 0.12);
        cr.lineTo(cx + Math.cos(sa) * r * 0.78, cy + Math.sin(sa) * r * 0.78);
        cr.stroke();
        cr.arc(cx + Math.cos(sa) * r * 0.72,
               cy + Math.sin(sa) * r * 0.72,
               r * 0.07, 0, 2 * Math.PI);
        cr.fill();
        cr.arc(cx, cy, r * 0.035, 0, 2 * Math.PI);
        cr.fill();

        cr.$dispose();
    }
});
