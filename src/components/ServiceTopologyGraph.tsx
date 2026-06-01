import {
  forwardRef,
  memo,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
} from "react";
import dagre from "dagre";
import {
  Background,
  Controls,
  getSmoothStepPath,
  Handle,
  MarkerType,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
  type NodeChange,
  type Edge,
  type EdgeMouseHandler,
  type Node,
  type NodeMouseHandler,
  type NodeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";

export type ServiceTopologyNodeData = {
  serviceName: string;
  status: "CONNECTED" | "PARTIAL" | "DISCONNECTED";
  localAddress: string;
  inbound: number;
  outbound: number;
  inboundServices?: string[];
  outboundServices?: string[];
};

export type ServiceTopologyEdgeData = {
  source: string;
  target: string;
  channelType: string;
  topic: string;
  status: "CONNECTED" | "CONNECTING" | "DISCONNECTED";
  lastActiveTime: string;
  errorCount: number;
};

export type ServiceTopologyGraphHandle = {
  exportPng: () => Promise<string | null>;
};

type TopologyTooltipState = {
  x: number;
  y: number;
  title: string;
  lines: string[];
};

type ServiceTopologyGraphProps = {
  nodes: ServiceTopologyNodeData[];
  edges: ServiceTopologyEdgeData[];
  storageKey?: string;
};

type ServiceTopologyGraphInnerProps = ServiceTopologyGraphProps & {
  forwardedRef?: React.Ref<ServiceTopologyGraphHandle>;
};

const NODE_WIDTH = 188;
const NODE_HEIGHT = 84;
const DEFAULT_STORAGE_KEY = "server-monitor-topology-positions";

type StoredPositionMap = Record<string, { x: number; y: number }>;

function normalizeStatus(status: string) {
  const upper = String(status || "").toUpperCase();
  if (upper === "CONNECTED") return { text: "正常", cls: "green" as const };
  if (upper === "CONNECTING" || upper === "PARTIAL") return { text: upper === "PARTIAL" ? "部分异常" : "连接中", cls: "orange" as const };
  return { text: "断开", cls: "red" as const };
}

function topologyStroke(status: string) {
  const upper = String(status || "").toUpperCase();
  if (upper === "CONNECTED") return "#16a34a";
  if (upper === "CONNECTING" || upper === "PARTIAL") return "#f59e0b";
  return "#ef4444";
}

function escapeXml(value: string) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function renderNodeSvg(node: Node<ServiceTopologyNodeData>, minX: number, minY: number) {
  const x = node.position.x - minX;
  const y = node.position.y - minY;
  const normalized = normalizeStatus(node.data.status);
  const border =
    normalized.cls === "green"
      ? "rgba(22,163,74,0.35)"
      : normalized.cls === "orange"
        ? "rgba(245,158,11,0.45)"
        : "rgba(239,68,68,0.4)";
  const pillFill = normalized.cls === "green" ? "#ebf8ef" : normalized.cls === "orange" ? "#fff4e5" : "#feecec";
  const pillText = normalized.cls === "green" ? "#16a34a" : normalized.cls === "orange" ? "#f59e0b" : "#ef4444";
  return `
    <g transform="translate(${x},${y})">
      <rect x="0" y="0" width="${NODE_WIDTH}" height="${NODE_HEIGHT}" rx="18" ry="18" fill="#ffffff" stroke="${border}" stroke-width="1.2" />
      <text x="14" y="24" font-size="15" font-weight="700" fill="#101828">${escapeXml(node.data.serviceName)}</text>
      <rect x="${NODE_WIDTH - 56}" y="10" width="42" height="22" rx="11" ry="11" fill="${pillFill}" />
      <text x="${NODE_WIDTH - 35}" y="25" text-anchor="middle" font-size="11" font-weight="700" fill="${pillText}">${escapeXml(normalized.text)}</text>
      <text x="14" y="50" font-size="12" fill="#667085">${escapeXml(node.data.localAddress || "-")}</text>
      <rect x="14" y="60" width="32" height="18" rx="9" ry="9" fill="#f5f7fb" />
      <text x="30" y="73" text-anchor="middle" font-size="11" font-weight="700" fill="#475467">入 ${node.data.inbound}</text>
      <rect x="54" y="60" width="32" height="18" rx="9" ry="9" fill="#f5f7fb" />
      <text x="70" y="73" text-anchor="middle" font-size="11" font-weight="700" fill="#475467">出 ${node.data.outbound}</text>
    </g>
  `;
}

function renderEdgeSvg(
  edge: Edge<ServiceTopologyEdgeData>,
  nodesById: Map<string, Node<ServiceTopologyNodeData>>,
  minX: number,
  minY: number,
) {
  const source = nodesById.get(edge.source);
  const target = nodesById.get(edge.target);
  if (!source || !target) {
    return "";
  }
  const sourceX = source.position.x + NODE_WIDTH / 2 - minX;
  const sourceY = source.position.y + NODE_HEIGHT - minY;
  const targetX = target.position.x + NODE_WIDTH / 2 - minX;
  const targetY = target.position.y - minY;
  const [path, labelX, labelY] = getSmoothStepPath({
    sourceX,
    sourceY,
    sourcePosition: Position.Bottom,
    targetX,
    targetY,
    targetPosition: Position.Top,
    borderRadius: 18,
  });
  const stroke = topologyStroke(edge.data?.status ?? "");
  const label = edge.data?.channelType && edge.data.channelType !== "-" ? edge.data.channelType : "";
  return `
    <g>
      <path d="${path}" fill="none" stroke="${stroke}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M ${targetX - 6} ${targetY - 10} L ${targetX + 6} ${targetY - 10} L ${targetX} ${targetY}" fill="${stroke}" />
      ${
        label
          ? `
            <rect x="${labelX - 18}" y="${labelY - 10}" width="36" height="18" rx="9" ry="9" fill="#ffffff" stroke="${stroke}" stroke-width="1.2" />
            <text x="${labelX}" y="${labelY + 3}" text-anchor="middle" font-size="10" font-weight="700" fill="#344054">${escapeXml(label)}</text>
          `
          : ""
      }
    </g>
  `;
}

async function svgMarkupToPngDataUrl(svgMarkup: string, width: number, height: number) {
  const svgBlob = new Blob([svgMarkup], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(svgBlob);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("SVG image load failed"));
      img.src = url;
    });
    const pixelRatio = Math.max(2, Math.min(window.devicePixelRatio || 1, 3));
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(width * pixelRatio);
    canvas.height = Math.ceil(height * pixelRatio);
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return null;
    }
    ctx.scale(pixelRatio, pixelRatio);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(image, 0, 0, width, height);
    return canvas.toDataURL("image/png");
  } finally {
    URL.revokeObjectURL(url);
  }
}

function readStoredPositions(storageKey: string): StoredPositionMap {
  if (typeof window === "undefined") {
    return {};
  }
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) {
      return {};
    }
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") {
      return {};
    }
    return Object.fromEntries(
      Object.entries(parsed as Record<string, { x?: unknown; y?: unknown }>)
        .filter(([, value]) => value && Number.isFinite(Number(value.x)) && Number.isFinite(Number(value.y)))
        .map(([key, value]) => [key, { x: Number(value.x), y: Number(value.y) }]),
    );
  } catch {
    return {};
  }
}

function writeStoredPositions(storageKey: string, nodes: Node<ServiceTopologyNodeData>[]) {
  if (typeof window === "undefined") {
    return;
  }
  try {
    const payload = Object.fromEntries(
      nodes.map((node) => [node.id, { x: node.position.x, y: node.position.y }]),
    );
    window.localStorage.setItem(storageKey, JSON.stringify(payload));
  } catch {
    // ignore localStorage failures; topology still works without persistence
  }
}

const ServiceNode = memo(({ data }: NodeProps<Node<ServiceTopologyNodeData>>) => {
  const normalized = normalizeStatus(data.status);
  return (
    <div className={`service-topology-node service-topology-node-${normalized.cls}`}>
      <Handle type="target" position={Position.Top} className="service-topology-handle" />
      <Handle type="source" position={Position.Bottom} className="service-topology-handle" />
      <div className="service-topology-node-head">
        <div className="service-topology-node-title">{data.serviceName}</div>
        <span className={`tag ${normalized.cls}`}>{normalized.text}</span>
      </div>
      <div className="service-topology-node-meta">{data.localAddress}</div>
      <div className="service-topology-node-stats">
        <span>入 {data.inbound}</span>
        <span>出 {data.outbound}</span>
      </div>
    </div>
  );
});

ServiceNode.displayName = "ServiceNode";

function buildLayout(nodes: ServiceTopologyNodeData[], edges: ServiceTopologyEdgeData[]) {
  const graph = new dagre.graphlib.Graph();
  graph.setDefaultEdgeLabel(() => ({}));
  graph.setGraph({
    rankdir: "TB",
    nodesep: 56,
    ranksep: 96,
    marginx: 32,
    marginy: 24,
  });

  nodes.forEach((node) => {
    graph.setNode(node.serviceName, { width: NODE_WIDTH, height: NODE_HEIGHT });
  });

  edges.forEach((edge) => {
    graph.setEdge(edge.source, edge.target);
  });

  dagre.layout(graph);

  const flowNodes: Node<ServiceTopologyNodeData>[] = nodes.map((node) => {
    const layoutNode = graph.node(node.serviceName);
    return {
      id: node.serviceName,
      type: "serviceNode",
      data: node,
      position: {
        x: (layoutNode?.x ?? 0) - NODE_WIDTH / 2,
        y: (layoutNode?.y ?? 0) - NODE_HEIGHT / 2,
      },
      sourcePosition: Position.Bottom,
      targetPosition: Position.Top,
      draggable: true,
    };
  });

  const flowEdges: Edge<ServiceTopologyEdgeData>[] = edges.map((edge, index) => ({
    id: `${edge.source}-${edge.target}-${index}`,
    source: edge.source,
    target: edge.target,
    data: edge,
    type: "smoothstep",
    animated: edge.status === "CONNECTING",
    label: edge.channelType === "-" ? "" : edge.channelType,
    labelStyle: {
      fontSize: 11,
      fontWeight: 700,
      fill: "#344054",
    },
    labelBgStyle: {
      fill: "#ffffff",
      fillOpacity: 0.95,
      stroke: topologyStroke(edge.status),
      strokeWidth: 1.5,
    },
    style: {
      stroke: topologyStroke(edge.status),
      strokeWidth: 2.5,
    },
    markerEnd: {
      type: MarkerType.ArrowClosed,
      width: 18,
      height: 18,
      color: topologyStroke(edge.status),
    },
  }));

  return { flowNodes, flowEdges };
}

function ServiceTopologyGraphInner({
  nodes,
  edges,
  storageKey = DEFAULT_STORAGE_KEY,
  forwardedRef,
}: ServiceTopologyGraphInnerProps) {
  const nodeTypes = useMemo(() => ({ serviceNode: ServiceNode }), []);
  const [graphNodes, setGraphNodes, onNodesChange] = useNodesState<Node<ServiceTopologyNodeData>>([]);
  const [graphEdges, setGraphEdges, onEdgesChange] = useEdgesState<Edge<ServiceTopologyEdgeData>>([]);
  const [tooltip, setTooltip] = useState<TopologyTooltipState | null>(null);
  const shellRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const { flowNodes, flowEdges } = buildLayout(nodes, edges);
    const storedPositions = readStoredPositions(storageKey);
    const positionedNodes = flowNodes.map((node) => ({
      ...node,
      position: storedPositions[node.id] ?? node.position,
    }));
    setGraphNodes(positionedNodes);
    setGraphEdges(flowEdges);
  }, [nodes, edges, setGraphEdges, setGraphNodes, storageKey]);

  useEffect(() => {
    if (graphNodes.length === 0) {
      return;
    }
    writeStoredPositions(storageKey, graphNodes);
  }, [graphNodes, storageKey]);

  const handleNodesChange = useCallback(
    (changes: NodeChange<Node<ServiceTopologyNodeData>>[]) => {
      onNodesChange(changes);
    },
    [onNodesChange],
  );

  const updateTooltipPosition = useCallback((event: ReactMouseEvent<Element>, title: string, lines: string[]) => {
    const rect = (event.currentTarget as Element).closest(".service-topology-flow-shell")?.getBoundingClientRect();
    if (!rect) return;
    setTooltip({
      x: event.clientX - rect.left + 14,
      y: event.clientY - rect.top + 14,
      title,
      lines,
    });
  }, []);

  const handleNodeEnter: NodeMouseHandler<Node<ServiceTopologyNodeData>> = useCallback(
    (event, node) => {
      const normalized = normalizeStatus(node.data.status);
      updateTooltipPosition(event, node.data.serviceName, [
        `状态: ${normalized.text}`,
        `监听: ${node.data.localAddress}`,
        `入向连接: ${node.data.inbound}`,
        `来自服务: ${node.data.inboundServices && node.data.inboundServices.length > 0 ? node.data.inboundServices.join(", ") : "-"}`,
        `出向连接: ${node.data.outbound}`,
        `连接到: ${node.data.outboundServices && node.data.outboundServices.length > 0 ? node.data.outboundServices.join(", ") : "-"}`,
      ]);
    },
    [updateTooltipPosition],
  );

  const handleNodeMove: NodeMouseHandler<Node<ServiceTopologyNodeData>> = useCallback(
    (event, node) => {
      const normalized = normalizeStatus(node.data.status);
      updateTooltipPosition(event, node.data.serviceName, [
        `状态: ${normalized.text}`,
        `监听: ${node.data.localAddress}`,
        `入向连接: ${node.data.inbound}`,
        `来自服务: ${node.data.inboundServices && node.data.inboundServices.length > 0 ? node.data.inboundServices.join(", ") : "-"}`,
        `出向连接: ${node.data.outbound}`,
        `连接到: ${node.data.outboundServices && node.data.outboundServices.length > 0 ? node.data.outboundServices.join(", ") : "-"}`,
      ]);
    },
    [updateTooltipPosition],
  );

  const handleEdgeEnter: EdgeMouseHandler<Edge<ServiceTopologyEdgeData>> = useCallback(
    (event, edge) => {
      const data = edge.data;
      if (!data) return;
      const normalized = normalizeStatus(data.status);
      updateTooltipPosition(event, `${data.source} → ${data.target}`, [
        `链路类型: ${data.channelType}`,
        `Topic: ${data.topic}`,
        `状态: ${normalized.text}`,
        `最近活跃: ${data.lastActiveTime}`,
        `错误次数: ${data.errorCount}`,
      ]);
    },
    [updateTooltipPosition],
  );

  const handleEdgeMove: EdgeMouseHandler<Edge<ServiceTopologyEdgeData>> = useCallback(
    (event, edge) => {
      const data = edge.data;
      if (!data) return;
      const normalized = normalizeStatus(data.status);
      updateTooltipPosition(event, `${data.source} → ${data.target}`, [
        `链路类型: ${data.channelType}`,
        `Topic: ${data.topic}`,
        `状态: ${normalized.text}`,
        `最近活跃: ${data.lastActiveTime}`,
        `错误次数: ${data.errorCount}`,
      ]);
    },
    [updateTooltipPosition],
  );

  useImperativeHandle(
    forwardedRef,
    () => ({
      async exportPng() {
        if (graphNodes.length === 0) {
          return null;
        }
        const padding = 40;
        const minX = Math.min(...graphNodes.map((node) => node.position.x)) - padding;
        const minY = Math.min(...graphNodes.map((node) => node.position.y)) - padding;
        const maxX = Math.max(...graphNodes.map((node) => node.position.x + NODE_WIDTH)) + padding;
        const maxY = Math.max(...graphNodes.map((node) => node.position.y + NODE_HEIGHT)) + padding;
        const width = Math.max(1, Math.ceil(maxX - minX));
        const height = Math.max(1, Math.ceil(maxY - minY));
        const nodesById = new Map(graphNodes.map((node) => [node.id, node]));
        const edgeMarkup = graphEdges.map((edge) => renderEdgeSvg(edge, nodesById, minX, minY)).join("");
        const nodeMarkup = graphNodes.map((node) => renderNodeSvg(node, minX, minY)).join("");
        const svgMarkup = `
          <svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
            <defs />
            <rect x="0" y="0" width="${width}" height="${height}" fill="#ffffff" />
            ${edgeMarkup}
            ${nodeMarkup}
          </svg>
        `;
        return await svgMarkupToPngDataUrl(svgMarkup, width, height);
      },
    }),
    [graphEdges, graphNodes],
  );

  return (
    <div ref={shellRef} className="service-topology-flow-shell">
      <ReactFlow
        nodes={graphNodes}
        edges={graphEdges}
        nodeTypes={nodeTypes}
        fitView
        fitViewOptions={{ padding: 0.14 }}
        minZoom={0.45}
        maxZoom={1.4}
        defaultEdgeOptions={{ type: "smoothstep" }}
        nodesDraggable
        nodesConnectable={false}
        elementsSelectable
        panOnScroll
        onNodesChange={handleNodesChange}
        onEdgesChange={onEdgesChange}
        onNodeMouseEnter={handleNodeEnter}
        onNodeMouseMove={handleNodeMove}
        onNodeMouseLeave={() => setTooltip(null)}
        onEdgeMouseEnter={handleEdgeEnter}
        onEdgeMouseMove={handleEdgeMove}
        onEdgeMouseLeave={() => setTooltip(null)}
      >
        <Background color="#d9e1ec" gap={20} size={1} />
        <Controls showInteractive={false} />
      </ReactFlow>
      {tooltip ? (
        <div
          className="network-topology-tooltip"
          style={{
            left: `${Math.min(tooltip.x, 820)}px`,
            top: `${Math.min(tooltip.y, 360)}px`,
          }}
        >
          <div className="network-topology-tooltip-title">{tooltip.title}</div>
          {tooltip.lines.map((line) => (
            <div key={line} className="network-topology-tooltip-line">{line}</div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export const ServiceTopologyGraph = forwardRef<ServiceTopologyGraphHandle, ServiceTopologyGraphProps>(
  function ServiceTopologyGraph(props, ref) {
    return (
      <ReactFlowProvider>
        <ServiceTopologyGraphInner {...props} forwardedRef={ref} />
      </ReactFlowProvider>
    );
  },
);
