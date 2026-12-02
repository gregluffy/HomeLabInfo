"use client";

import { createContext, memo, useContext } from 'react';
import {
  Handle, Position, NodeResizer, BaseEdge, EdgeLabelRenderer, getSmoothStepPath,
  type NodeProps, type EdgeProps,
} from '@xyflow/react';
import { Link2, Box } from 'lucide-react';
import {
  CABLES, EQUIPMENT_BY_KIND,
  type AgentInfo, type CableEdge, type EquipmentNode, type NoteNode, type ScannedDevice, type ZoneNode,
} from '@/lib/houseLayout';
import type { AgentStats } from '@/lib/types';

// Live device/agent data is shared through context rather than stored on nodes,
// so the saved/exported JSON never contains stale status snapshots.
/** Result of the last reachability check of an agent (GET /agents/{id}/stats). */
export interface AgentProbe {
  ok: boolean;
  stats: AgentStats | null;
  checkedAt: number;
}

export interface LiveData {
  devices: Map<number, ScannedDevice>;
  agents: Map<number, AgentInfo>;
  agentStatus: Map<number, AgentProbe>;
}
export const EMPTY_LIVE: LiveData = { devices: new Map(), agents: new Map(), agentStatus: new Map() };
export const LiveDataContext = createContext<LiveData>(EMPTY_LIVE);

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
  // Prefer the agent's own answer; fall back to the scanned device with the same IP until it has been checked.
  const probe = live.agentStatus.get(a.id);
  const dev = [...live.devices.values()].find(d => d.ipAddress === host);
  const online = probe ? probe.ok : dev ? dev.status === 'Online' : undefined;
  return { name: a.name, ip: host ?? '', online, containers: probe?.stats?.containers?.length };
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

function StatusPill({ state }: { state: 'online' | 'offline' | 'checking' | 'missing' }) {
  const styles = {
    online:   'text-emerald-300 bg-emerald-500/10 border-emerald-500/30',
    offline:  'text-rose-300 bg-rose-500/10 border-rose-500/30',
    checking: 'text-neutral-400 bg-white/5 border-white/10',
    missing:  'text-amber-300 bg-amber-500/10 border-amber-500/30',
  }[state];
  const dot = { online: 'bg-emerald-400 shadow-[0_0_6px_#34d399]', offline: 'bg-rose-500', checking: 'bg-neutral-500 animate-pulse', missing: 'bg-amber-400' }[state];
  return (
    <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[9px] font-bold uppercase tracking-wider shrink-0 ${styles}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${dot}`} />
      {state === 'checking' ? '…' : state}
    </span>
  );
}

export const EquipmentNodeView = memo(function EquipmentNodeView({ data, selected }: NodeProps<EquipmentNode>) {
  const spec = EQUIPMENT_BY_KIND[data.kind] ?? EQUIPMENT_BY_KIND.router;
  const Icon = spec.icon;
  const linked = useLinkedInfo(data.link);

  const state = !linked ? null
    : 'missing' in linked ? 'missing'
    : linked.online === true ? 'online'
    : linked.online === false ? 'offline'
    : 'checking';
  const offline = state === 'offline';

  return (
    <div
      className={`group relative bg-neutral-900/95 border-2 rounded-xl px-3 py-2.5 w-[190px] shadow-lg transition-all ${offline ? 'border-dashed opacity-75' : ''} ${selected ? 'ring-2 ring-white/70' : ''}`}
      style={{
        borderColor: offline ? '#f43f5ecc' : `${spec.color}cc`,
        boxShadow: offline ? '0 4px 20px #f43f5e22' : `0 4px 20px ${spec.color}22`,
      }}
      title={linked && !('missing' in linked) ? 'Right-click for details' : undefined}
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
      </div>
      {state && linked && (
        <div className="mt-2 pt-2 border-t border-white/5 flex items-center gap-1.5 text-[10px] font-mono text-neutral-400">
          <Link2 className="w-3 h-3 shrink-0" />
          <span className="truncate flex-1" title={'missing' in linked ? undefined : linked.name}>
            {'missing' in linked ? 'removed' : linked.ip || linked.name}
          </span>
          {!('missing' in linked) && linked.containers != null && (
            <span className="inline-flex items-center gap-0.5 text-cyan-300/80 shrink-0" title={`${linked.containers} containers`}>
              <Box className="w-3 h-3" />{linked.containers}
            </span>
          )}
          <StatusPill state={state} />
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
