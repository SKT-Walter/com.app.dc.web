import { useEffect, useMemo, useRef } from "react";
import * as echarts from "echarts/core";
import { GridComponent, TooltipComponent } from "echarts/components";
import type { ComposeOption } from "echarts/core";
import type { LineSeriesOption } from "echarts/charts";
import { LineChart } from "echarts/charts";
import { CanvasRenderer } from "echarts/renderers";

echarts.use([LineChart, GridComponent, TooltipComponent, CanvasRenderer]);

type Point = {
  time: string;
  value: number;
};

type EChartsOption = ComposeOption<LineSeriesOption>;

function compactTime(value: string) {
  const text = String(value ?? "");
  if (text.length >= 16) {
    return text.slice(5, 16);
  }
  return text;
}

function formatPercent(value: number) {
  if (!Number.isFinite(value)) {
    return "0%";
  }
  return `${value.toFixed(2).replace(/\.?0+$/, "")}%`;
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
  const chartRef = useRef<HTMLDivElement | null>(null);
  const echartsRef = useRef<echarts.EChartsType | null>(null);

  const safePoints = useMemo(
    () => (Array.isArray(points) ? points.filter((item) => Number.isFinite(Number(item?.value))) : []),
    [points],
  );

  useEffect(() => {
    if (!chartRef.current || safePoints.length === 0) {
      return undefined;
    }

    const chart = echartsRef.current ?? echarts.init(chartRef.current, undefined, { renderer: "canvas" });
    echartsRef.current = chart;

    const option: EChartsOption = {
      animation: false,
      grid: {
        top: 24,
        left: 54,
        right: 24,
        bottom: 44,
      },
      tooltip: {
        trigger: "axis",
        backgroundColor: "rgba(15, 23, 42, 0.92)",
        borderWidth: 0,
        padding: [10, 12],
        textStyle: {
          color: "#f8fafc",
          fontSize: 12,
          fontWeight: 600,
        },
        axisPointer: {
          type: "cross",
          label: {
            backgroundColor: "#1d4ed8",
            color: "#ffffff",
          },
          lineStyle: {
            color: "#94a3b8",
            type: "dashed",
          },
          crossStyle: {
            color: "#94a3b8",
            type: "dashed",
          },
        },
        formatter: (params: any) => {
          const item = Array.isArray(params) ? params[0] : params;
          const time = String(item?.axisValue ?? "");
          const value = Number(item?.data ?? 0);
          return `${time}<br/>${title}：${formatPercent(value)}`;
        },
      },
      xAxis: {
        type: "category",
        boundaryGap: false,
        data: safePoints.map((item) => item.time),
        axisLine: {
          lineStyle: {
            color: "#cbd5e1",
          },
        },
        axisTick: {
          show: false,
        },
        axisLabel: {
          color: "#64748b",
          fontSize: 11,
          margin: 12,
          formatter: (value: string) => compactTime(value),
        },
      },
      yAxis: {
        type: "value",
        min: 0,
        max: 100,
        axisLine: {
          show: false,
        },
        axisTick: {
          show: false,
        },
        axisLabel: {
          color: "#64748b",
          fontSize: 11,
          formatter: (value: number) => `${Math.round(value)}%`,
        },
        splitLine: {
          lineStyle: {
            color: "#e2e8f0",
            type: "dashed",
          },
        },
      },
      series: [
        {
          type: "line",
          smooth: 0.25,
          data: safePoints.map((item) => Number(item.value)),
          showSymbol: false,
          symbol: "circle",
          symbolSize: 7,
          lineStyle: {
            width: 2.5,
            color,
          },
          itemStyle: {
            color,
            borderColor: "#ffffff",
            borderWidth: 2,
          },
          areaStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: `${color}33` },
              { offset: 1, color: `${color}05` },
            ]),
          },
          emphasis: {
            focus: "series",
            scale: true,
            itemStyle: {
              color,
            },
          },
        },
      ],
    };

    chart.setOption(option, true);

    const resizeObserver = new ResizeObserver(() => {
      chart.resize();
    });
    resizeObserver.observe(chartRef.current);

    return () => {
      resizeObserver.disconnect();
    };
  }, [color, safePoints, title]);

  useEffect(() => {
    return () => {
      echartsRef.current?.dispose();
      echartsRef.current = null;
    };
  }, []);

  return (
    <div className="monitor-chart-card">
      <div className="monitor-chart-title">{title}</div>
      {safePoints.length === 0 ? (
        <div className="monitor-chart-empty">最近 10 天暂无可展示的数据。</div>
      ) : (
        <div ref={chartRef} className="monitor-chart-canvas" role="img" aria-label={title} />
      )}
    </div>
  );
}
