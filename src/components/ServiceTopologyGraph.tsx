import { memo, useCallback, useEffect, useMemo, useState, type MouseEvent as ReactMouseEvent } from "react";
import dagre from "dagre";
import {
  Background,
  Controls,
  Handle,
  MarkerType,
  MiniMap,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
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

type TopologyTooltipState = {
  x: number;
  y: number;
  title: string;
  lines: string[];
};

type ServiceTopologyGraphProps = {
  nodes: ServiceTopologyNodeData[];
  edges: ServiceTopologyEdgeData[];
};

const NODE_WIDTH = 188;
const NODE_HEIGHT = 84;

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
    label: edge.channelType === "subscribe" ? "SUB" : "REQ",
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

function ServiceTopologyGraphInner({ nodes, edges }: ServiceTopologyGraphProps) {
  const nodeTypes = useMemo(() => ({ serviceNode: ServiceNode }), []);
  const [graphNodes, setGraphNodes, onNodesChange] = useNodesState<Node<ServiceTopologyNodeData>>([]);
  const [graphEdges, setGraphEdges, onEdgesChange] = useEdgesState<Edge<ServiceTopologyEdgeData>>([]);
  const [tooltip, setTooltip] = useState<TopologyTooltipState | null>(null);

  useEffect(() => {
    const { flowNodes, flowEdges } = buildLayout(nodes, edges);
    setGraphNodes(flowNodes);
    setGraphEdges(flowEdges);
  }, [nodes, edges]);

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
        `出向连接: ${node.data.outbound}`,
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
        `出向连接: ${node.data.outbound}`,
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

  return (
    <div className="service-topology-flow-shell">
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
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onNodeMouseEnter={handleNodeEnter}
        onNodeMouseMove={handleNodeMove}
        onNodeMouseLeave={() => setTooltip(null)}
        onEdgeMouseEnter={handleEdgeEnter}
        onEdgeMouseMove={handleEdgeMove}
        onEdgeMouseLeave={() => setTooltip(null)}
      >
        <Background color="#d9e1ec" gap={20} size={1} />
        <MiniMap pannable zoomable className="service-topology-minimap" />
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

export function ServiceTopologyGraph(props: ServiceTopologyGraphProps) {
  return (
    <ReactFlowProvider>
      <ServiceTopologyGraphInner {...props} />
    </ReactFlowProvider>
  );
}
