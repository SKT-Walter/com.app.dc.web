type Point = {
  time: string;
  value: number;
};

function compactTime(value: string) {
  const text = String(value ?? "");
  return text.length >= 16 ? text.slice(5, 16).replace(" ", "\n") : text;
}

function percentLabel(value: number) {
  return `${Math.round(value)}%`;
}

export function LineTrendChart({
  title,
  points,
  color = "#2563eb",
}: {
  title: string;
  points: Point[];
  color?: string;
}) {
  const width = 760;
  const height = 220;
  const padding = { top: 20, right: 20, bottom: 34, left: 42 };
  const chartWidth = width - padding.left - padding.right;
  const chartHeight = height - padding.top - padding.bottom;
  const safePoints = Array.isArray(points) ? points.filter((item) => Number.isFinite(Number(item?.value))) : [];
  const values = safePoints.map((item) => Number(item.value));
  const maxValue = Math.max(100, values.length > 0 ? Math.max(...values) : 0);
  const minValue = 0;

  const toX = (index: number) =>
    safePoints.length <= 1 ? padding.left + chartWidth / 2 : padding.left + (index / (safePoints.length - 1)) * chartWidth;
  const toY = (value: number) => padding.top + chartHeight - ((value - minValue) / (maxValue - minValue || 1)) * chartHeight;

  const line = safePoints
    .map((point, index) => `${toX(index)},${toY(Number(point.value))}`)
    .join(" ");

  const last = safePoints.length > 0 ? safePoints[safePoints.length - 1] : null;
  const yTicks = [0, 25, 50, 75, 100].map((tick) => ({
    value: tick,
    y: toY(tick),
  }));
  const xLabels = safePoints.length <= 2
    ? safePoints.map((point, index) => ({ value: point.time, x: toX(index) }))
    : [
        { value: safePoints[0].time, x: toX(0) },
        { value: safePoints[Math.floor((safePoints.length - 1) / 2)].time, x: toX(Math.floor((safePoints.length - 1) / 2)) },
        { value: safePoints[safePoints.length - 1].time, x: toX(safePoints.length - 1) },
      ];

  return (
    <div className="monitor-chart-card">
      <div className="monitor-chart-title">{title}</div>
      {safePoints.length === 0 ? (
        <div className="monitor-chart-empty">最近 10 天暂无可展示的数据。</div>
      ) : (
        <svg viewBox={`0 0 ${width} ${height}`} className="monitor-chart-svg" role="img" aria-label={title}>
          {yTicks.map((tick) => (
            <g key={tick.value}>
              <line x1={padding.left} y1={tick.y} x2={width - padding.right} y2={tick.y} className="monitor-chart-grid" />
              <text x={padding.left - 8} y={tick.y + 4} textAnchor="end" className="monitor-chart-axis">
                {percentLabel(tick.value)}
              </text>
            </g>
          ))}
          <polyline fill="none" stroke={color} strokeWidth="2.5" points={line} />
          {safePoints.map((point, index) => (
            <circle key={`${point.time}-${index}`} cx={toX(index)} cy={toY(Number(point.value))} r="3.5" fill={color}>
              <title>{`${point.time}\n${Number(point.value).toFixed(2)}%`}</title>
            </circle>
          ))}
          {last ? (
            <circle cx={toX(safePoints.length - 1)} cy={toY(Number(last.value))} r="5.5" fill={color}>
              <title>{`${last.time}\n${Number(last.value).toFixed(2)}%`}</title>
            </circle>
          ) : null}
          {xLabels.map((label, index) => (
            <text key={`${label.value}-${index}`} x={label.x} y={height - 10} textAnchor="middle" className="monitor-chart-axis">
              {compactTime(label.value)}
            </text>
          ))}
        </svg>
      )}
    </div>
  );
}
