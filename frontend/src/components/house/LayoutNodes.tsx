"use client";

import { createContext, memo, useContext } from 'react';
import {
  Handle, Position, NodeResizer, BaseEdge, EdgeLabelRenderer, getSmoothStepPath,
  type NodeProps, type EdgeProps,
} from '@xyflow/react';
import { Link2 } from 'lucide-react';
import {
  CABLES, EQUIPMENT_BY_KIND,
  type AgentInfo, type CableEdge, type EquipmentNode, type NoteNode, type ScannedDevice, type ZoneNode,
} from '@/lib/houseLayout';

// Live device/agent data is shared through context rather than stored on nodes,
// so the saved/exported JSON never contains stale status snapshots.
export interface LiveData {
  devices: Map<number, ScannedDevice>;
  agents: Map<number, AgentInfo>;
}
export const LiveDataContext = createContext<LiveData>({ devices: new Map(), agents: new Map() });

export function agentHost(agent: AgentInfo): string | null {
  try { return new URL(agent.endpointUrl).hostname; } catch { return null; }
}

/** Resolve what a node's link points at right now: name, IP and online state. */
export function useLinkedInfo(link: EquipmentNode['data']['link']) {
  const live = useContext(LiveDataContext);
  if (!link) return null;
  if (link.kind === 'device') {
    const d = live.devices.get(link.id);
    if (!d) return { missing: true as const };
    return { name: d.hostName, ip: d.ipAddress, online: d.status === 'Online' };
  }
  const a = live.agents.get(link.id);
  if (!a) return { missing: true as const };
  const host = agentHost(a);
  const dev = [...live.devices.values()].find(d => d.ipAddress === host);
  return { name: a.name, ip: host ?? '', online: dev ? dev.status === 'Online' : undefined };
}

const HANDLE_CLS = '!w-2.5 !h-2.5 !bg-neutral-400 !border-neutral-900 opacity-0 group-hover:opacity-100 transition-opacity';

function SideHandles() {
  // ConnectionMode.Loose lets any handle start or end a cable.
  return (
    <>
      <Handle type="source" position={Position.Top} id="t" className={HANDLE_CLS} />
      <Handle type="source" position={Position.Right} id="r" className={HANDLE_CLS} />
      <Handle type="source" position={Position.Bottom} id="b" className={HANDLE_CLS} />
      <Handle type="source" position={Position.Left} id="l" className={HANDLE_CLS} />
    </>
  );
}

export const EquipmentNodeView = memo(function EquipmentNodeView({ data, selected }: NodeProps<EquipmentNode>) {
  const spec = EQUIPMENT_BY_KIND[data.kind] ?? EQUIPMENT_BY_KIND.router;
  const Icon = spec.icon;
  const linked = useLinkedInfo(data.link);

  let dot = 'bg-neutral-600';
  let statusTitle = 'Not linked to a real device';
  if (linked && 'missing' in linked) { dot = 'bg-amber-500'; statusTitle = 'Linked device no longer exists'; }
  else if (linked?.online === true) { dot = 'bg-emerald-400 shadow-[0_0_6px_#34d399]'; statusTitle = 'Online'; }
  else if (linked?.online === false) { dot = 'bg-rose-500'; statusTitle = 'Offline'; }
  else if (linked) { dot = 'bg-sky-500'; statusTitle = 'Linked (status unknown)'; }

  return (
    <div
      className={`group relative bg-neutral-900/95 border-2 rounded-xl px-3 py-2.5 w-[180px] shadow-lg transition-shadow ${selected ? 'ring-2 ring-white/70' : ''}`}
      style={{ borderColor: `${spec.color}cc`, boxShadow: `0 4px 20px ${spec.color}22` }}
    >
      <SideHandles />
      <div className="flex items-center gap-2.5">
        <div className="p-1.5 rounded-lg shrink-0" style={{ background: `${spec.color}22`, color: spec.color }}>
          <Icon className="w-5 h-5" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-[13px] font-bold text-white truncate" title={data.label}>{data.label}</div>
          <div className="text-[10px] text-neutral-500 truncate" title={data.model || spec.label}>{data.model || spec.label}</div>
        </div>
        <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${dot}`} title={statusTitle} />
      </div>
      {linked && !('missing' in linked) && (
        <div className="mt-2 pt-2 border-t border-white/5 flex items-center gap-1.5 text-[10px] font-mono text-neutral-400">
          <Link2 className="w-3 h-3 shrink-0" />
          <span className="truncate" title={linked.name}>{linked.ip || linked.name}</span>
        </div>
      )}
    </div>
  );
});

export const ZoneNodeView = memo(function ZoneNodeView({ data, selected }: NodeProps<ZoneNode>) {
  return (
    <>
      <NodeResizer
        isVisible={selected}
        minWidth={240}
        minHeight={120}
        color={data.color}
        lineClassName="!border-2"
        handleClassName="!w-2.5 !h-2.5 !rounded-sm"
      />
      <div
        className="w-full h-full rounded-2xl border-2 border-dashed"
        style={{ borderColor: `${data.color}99`, background: `${data.color}0d` }}
      >
        <div
          className="absolute -top-3 left-4 px-3 py-0.5 rounded-full text-xs font-black uppercase tracking-wider text-neutral-950"
          style={{ background: data.color }}
        >
          {data.label}
        </div>
      </div>
    </>
  );
});

export const NoteNodeView = memo(function NoteNodeView({ data, selected }: NodeProps<NoteNode>) {
  return (
    <div className={`bg-yellow-200/90 text-neutral-900 text-xs rounded-md px-3 py-2 w-[180px] min-h-[48px] shadow-md whitespace-pre-wrap break-words ${selected ? 'ring-2 ring-white/70' : ''}`}>
      {data.text || 'Empty note'}
    </div>
  );
});

export const CableEdgeView = memo(function CableEdgeView(props: EdgeProps<CableEdge>) {
  const { sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data, selected, markerEnd } = props;
  const cable = CABLES[data?.cable ?? 'cat6'] ?? CABLES.cat6;
  const [path, labelX, labelY] = getSmoothStepPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, borderRadius: 12 });

  return (
    <>
      <BaseEdge
        path={path}
        markerEnd={markerEnd}
        style={{
          stroke: cable.color,
          strokeWidth: selected ? cable.width + 1.5 : cable.width,
          strokeDasharray: cable.dashed ? '6 5' : undefined,
          filter: selected ? `drop-shadow(0 0 4px ${cable.color})` : undefined,
        }}
      />
      {data?.label && (
        <EdgeLabelRenderer>
          <div
            className="absolute pointer-events-none px-2 py-0.5 rounded-md text-[10px] font-mono font-semibold bg-neutral-950/90 border"
            style={{ transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`, borderColor: `${cable.color}88`, color: cable.color }}
          >
            {data.label}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
});

export const nodeTypes = { equipment: EquipmentNodeView, zone: ZoneNodeView, note: NoteNodeView };
export const edgeTypes = { cable: CableEdgeView };
