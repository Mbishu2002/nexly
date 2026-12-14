/* Stacked columns: queue items per day, reports under flags.
 *
 * Colours are the two logo colours, checked with the dataviz validator
 * (light surface #ffffff): CVD ΔE 27.2, normal-vision ΔE 37.3, both pass.
 * Orange is 2.81:1 against white, under 3:1, so the chart always carries a
 * legend, direct labels and a table view; no value depends on telling the
 * colours apart. */

import { useEffect, useRef, useState } from "react";

export interface DayCount {
  date: Date;
  reports: number;
  flags: number;
}

const SERIES = [
  { key: "reports", label: "Reports", color: "var(--blue)" },
  { key: "flags", label: "Flags", color: "var(--orange)" },
] as const;

const H = 240;
const PAD = { top: 12, right: 64, bottom: 28, left: 30 };
const GAP = 2; // surface gap between stacked segments
const R = 4; // rounded data end

function niceMax(n: number): { max: number; step: number } {
  const step = n <= 5 ? 1 : n <= 10 ? 2 : n <= 25 ? 5 : 10;
  return { max: Math.max(step, Math.ceil(n / step) * step), step };
}

/** A column segment with a rounded top and a square base. */
function topRounded(x: number, y: number, w: number, h: number) {
  const r = Math.min(R, h, w / 2);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

const dayLabel = (d: Date) => d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric" });

export function IntakeChart({ days }: { days: DayCount[] }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  const [hover, setHover] = useState<number | null>(null);
  const [asTable, setAsTable] = useState(false);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(320, e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const totals = days.map((d) => d.reports + d.flags);
  const { max, step } = niceMax(Math.max(1, ...totals));
  const plotW = width - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;
  const band = plotW / days.length;
  const colW = Math.min(24, band * 0.62);
  const y = (v: number) => PAD.top + plotH - (v / max) * plotH;
  const ticks = Array.from({ length: max / step + 1 }, (_, i) => i * step);
  const last = days.length - 1;

  return (
    <div className="chart">
      <div className="chart-bar">
        <ul className="legend" aria-label="Legend">
          {SERIES.map((s) => (
            <li key={s.key}>
              <span className="swatch" style={{ background: s.color }} aria-hidden="true" />
              {s.label}
            </li>
          ))}
        </ul>
        <button type="button" className="btn btn-line btn-small" onClick={() => setAsTable((v) => !v)}>
          {asTable ? "Show chart" : "Show table"}
        </button>
      </div>

      {asTable ? (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr><th scope="col">Day</th><th scope="col" className="num">Reports</th><th scope="col" className="num">Flags</th><th scope="col" className="num">Total</th></tr>
            </thead>
            <tbody>
              {days.map((d, i) => (
                <tr key={i}>
                  <th scope="row">{i === last ? "Today" : dayLabel(d.date)}</th>
                  <td className="num">{d.reports}</td>
                  <td className="num">{d.flags}</td>
                  <td className="num">{totals[i]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="chart-plot" ref={box} onMouseLeave={() => setHover(null)}>
          <svg width={width} height={H} role="img" aria-label="Queue items per day for the last 14 days. Use Show table for the values.">
            {ticks.map((t) => (
              <g key={t}>
                <line x1={PAD.left} x2={PAD.left + plotW} y1={y(t)} y2={y(t)} className={t === 0 ? "axis" : "grid"} />
                <text x={PAD.left - 8} y={y(t)} dy="0.32em" textAnchor="end" className="tick">{t}</text>
              </g>
            ))}

            {days.map((d, i) => {
              const cx = PAD.left + band * i + band / 2;
              const x = cx - colW / 2;
              const rH = (d.reports / max) * plotH;
              const fH = (d.flags / max) * plotH;
              const base = y(0);
              const dim = hover !== null && hover !== i;
              return (
                <g key={i} opacity={dim ? 0.45 : 1}>
                  {d.reports > 0 && (
                    d.flags > 0
                      ? <rect x={x} y={base - rH} width={colW} height={rH} fill={SERIES[0].color} />
                      : <path d={topRounded(x, base - rH, colW, rH)} fill={SERIES[0].color} />
                  )}
                  {/* The gap comes out of the upper segment, so the stack's top stays on scale. */}
                  {d.flags > 0 && (
                    <path
                      d={topRounded(x, base - rH - fH, colW, Math.max(1, fH - (d.reports > 0 ? GAP : 0)))}
                      fill={SERIES[1].color}
                    />
                  )}
                  {(i % 2 === last % 2) && (
                    <text x={cx} y={H - 8} textAnchor="middle" className="tick">
                      {i === last ? "Today" : dayLabel(d.date)}
                    </text>
                  )}
                  {/* Direct labels on the last column only. */}
                  {i === last && d.reports > 0 && rH >= 12 && (
                    <text x={x + colW + 8} y={base - rH / 2} dy="0.32em" className="direct">Reports</text>
                  )}
                  {i === last && d.flags > 0 && fH >= 12 && (
                    <text x={x + colW + 8} y={base - rH - fH / 2} dy="0.32em" className="direct">Flags</text>
                  )}
                  <rect
                    x={PAD.left + band * i}
                    y={PAD.top}
                    width={band}
                    height={plotH}
                    fill="transparent"
                    onMouseEnter={() => setHover(i)}
                  />
                </g>
              );
            })}
          </svg>

          {hover !== null && (
            <div
              className="tooltip"
              style={{
                left: Math.min(width - 150, Math.max(0, PAD.left + band * hover + band / 2 - 70)),
                top: Math.max(0, y(totals[hover]) - 96),
              }}
              role="status"
            >
              <b>{hover === last ? "Today" : days[hover].date.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short" })}</b>
              {SERIES.map((s) => (
                <span key={s.key} className="tooltip-row">
                  <span className="swatch" style={{ background: s.color }} aria-hidden="true" />
                  {s.label}
                  <b>{days[hover][s.key]}</b>
                </span>
              ))}
              <span className="tooltip-row total">Total<b>{totals[hover]}</b></span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
