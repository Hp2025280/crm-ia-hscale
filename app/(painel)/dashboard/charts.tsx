/** SVG charts with the Plenum markup (svg.ch, viewBox 640 wide). Server-rendered, no JS. */

function niceMax(max: number): number {
  if (max <= 0) return 1;
  const ex = 10 ** Math.floor(Math.log10(max));
  const unit = max / ex > 5 ? 2 : 0.5;
  return Math.ceil(((max / ex) * 1.1) / unit) * unit * ex || 1;
}

export function LineChart({
  values,
  labels,
  format,
}: {
  values: number[];
  labels: string[];
  format: (v: number) => string;
}) {
  const W = 640;
  const H = 210;
  const m = { l: 48, r: 10, t: 10, b: 24 };
  const iw = W - m.l - m.r;
  const ih = H - m.t - m.b;
  const n = values.length;
  const mx = niceMax(Math.max(0, ...values));
  const x = (i: number) => m.l + (n < 2 ? iw / 2 : (iw * i) / (n - 1));
  const y = (v: number) => m.t + ih - (ih * v) / mx;
  const step = Math.ceil(n / 7);
  const d = values.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(" ");
  return (
    <svg className="ch" viewBox={`0 0 ${W} ${H}`} role="img">
      <defs>
        <linearGradient id="ga" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1350b8" stopOpacity=".12" />
          <stop offset="1" stopColor="#1350b8" stopOpacity="0" />
        </linearGradient>
      </defs>
      {[0, 1, 2, 3, 4].map((k) => {
        const yy = y((mx * k) / 4);
        return (
          <g key={k}>
            <line x1={m.l} x2={W - m.r} y1={yy} y2={yy} stroke="#eceff3" />
            <text x={m.l - 6} y={yy + 4} textAnchor="end">
              {format((mx * k) / 4)}
            </text>
          </g>
        );
      })}
      {labels.map((label, i) =>
        i % step === 0 ? (
          <text key={i} x={x(i)} y={H - 6} textAnchor="middle">
            {label}
          </text>
        ) : null,
      )}
      {n > 0 && (
        <>
          <path d={`${d} L${x(n - 1)} ${y(0)} L${x(0)} ${y(0)}Z`} fill="url(#ga)" />
          <path
            d={d}
            fill="none"
            stroke="#1350b8"
            strokeWidth="2"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        </>
      )}
      {values.map((v, i) => {
        const last = i === n - 1;
        return (
          <circle
            key={i}
            cx={x(i)}
            cy={y(v)}
            r={last ? 4 : 7}
            fill={last ? "#1350b8" : "transparent"}
            stroke={last ? "#fff" : "none"}
            strokeWidth="2"
          >
            <title>{`${labels[i]}: ${format(v)}`}</title>
          </circle>
        );
      })}
    </svg>
  );
}

export function BarChart({ values, labels }: { values: number[]; labels: string[] }) {
  const W = 640;
  const H = 190;
  const m = { l: 34, r: 10, t: 10, b: 24 };
  const iw = W - m.l - m.r;
  const ih = H - m.t - m.b;
  const n = values.length || 1;
  const mx = Math.max(4, Math.ceil(Math.max(0, ...values) / 4) * 4);
  const bw = Math.min(40, (iw / n) * 0.6);
  const step = Math.ceil(n / 8);
  return (
    <svg className="ch" viewBox={`0 0 ${W} ${H}`} role="img">
      {[0, 1, 2, 3, 4].map((k) => {
        const yy = m.t + ih - (ih * k) / 4;
        return (
          <g key={k}>
            <line x1={m.l} x2={W - m.r} y1={yy} y2={yy} stroke="#eceff3" />
            <text x={m.l - 6} y={yy + 4} textAnchor="end">
              {Math.round((mx * k) / 4)}
            </text>
          </g>
        );
      })}
      {values.map((v, i) => {
        const cx = m.l + (iw * (i + 0.5)) / n;
        const hh = (ih * v) / mx;
        return (
          <g key={i}>
            <rect x={cx - bw / 2} y={m.t + ih - hh} width={bw} height={hh} rx="3" fill="#1350b8">
              <title>{`${labels[i]}: ${v}`}</title>
            </rect>
            {i % step === 0 && (
              <text x={cx} y={H - 6} textAnchor="middle">
                {labels[i]}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
