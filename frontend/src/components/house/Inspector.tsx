"use client";

import { useContext } from 'react';
import { Trash2, X, Unlink } from 'lucide-react';
import {
  CABLES, EQUIPMENT, EQUIPMENT_BY_KIND, ZONE_COLORS,
  type CableData, type CableEdge, type CableType, type DeviceLink, type EquipmentData,
  type EquipmentKind, type LayoutNode, type NoteData, type ZoneData,
} from '@/lib/houseLayout';
import { LiveDataContext, agentHost, useLinkedInfo } from './LayoutNodes';

const inputCls = 'w-full bg-black/50 border border-white/10 rounded-lg px-3 py-2 text-sm text-white outline-none focus:border-indigo-500 transition-colors';
const labelCls = 'block text-[11px] font-semibold uppercase tracking-wider text-neutral-400 mb-1.5 mt-4 first:mt-0';

interface Props {
  node: LayoutNode | null;
  edge: CableEdge | null;
  onNodeData: (id: string, patch: Partial<EquipmentData & ZoneData & NoteData>) => void;
  onEdgeData: (id: string, patch: Partial<CableData>) => void;
  onDelete: () => void;
  onClose: () => void;
}

function LinkPicker({ data, onChange }: { data: EquipmentData; onChange: (patch: Partial<EquipmentData>) => void }) {
  const live = useContext(LiveDataContext);
  const linked = useLinkedInfo(data.link);
  const value = data.link ? `${data.link.kind}:${data.link.id}` : '';
  const devices = [...live.devices.values()].sort((a, b) => (a.hostName || '').localeCompare(b.hostName || ''));
  const agents = [...live.agents.values()];
  const defaultLabels = new Set(EQUIPMENT.map(e => e.label));

  const select = (v: string) => {
    if (!v) return onChange({ link: undefined });
    const [kind, idStr] = v.split(':');
    const id = Number(idStr);
    let link: DeviceLink;
    let name: string | undefined;
    if (kind === 'device') {
      const d = live.devices.get(id);
      link = { kind: 'device', id, mac: d?.macAddress || undefined };
      name = d?.hostName;
    } else {
      link = { kind: 'agent', id };
      name = live.agents.get(id)?.name;
    }
    // Only auto-name components that still carry their generic catalog name.
    const patch: Partial<EquipmentData> = { link };
    if (name && name !== 'Unknown' && defaultLabels.has(data.label)) patch.label = name;
    onChange(patch);
  };

  return (
    <>
      <label className={labelCls}>Real device</label>
      <div className="flex gap-2">
        <select value={value} onChange={e => select(e.target.value)} className={inputCls}>
          <option value="">— Not linked —</option>
          {devices.length > 0 && (
            <optgroup label="Scanned devices">
              {devices.map(d => (
                <option key={d.id} value={`device:${d.id}`}>
                  {d.hostName || d.macAddress || 'Unknown'} {d.ipAddress ? `(${d.ipAddress})` : ''}
                </option>
              ))}
            </optgroup>
          )}
          {agents.length > 0 && (
            <optgroup label="VM agents">
              {agents.map(a => (
                <option key={a.id} value={`agent:${a.id}`}>{a.name} ({agentHost(a) ?? a.endpointUrl})</option>
              ))}
            </optgroup>
          )}
        </select>
        {data.link && (
          <button onClick={() => select('')} className="px-2 rounded-lg border border-white/10 text-neutral-400 hover:text-white" title="Unlink">
            <Unlink className="w-4 h-4" />
          </button>
        )}
      </div>
      {linked && (
        <div className="mt-2 text-[11px] font-mono rounded-lg bg-black/40 border border-white/5 p-2 text-neutral-400 space-y-0.5">
          {'missing' in linked ? (
            <div className="text-amber-400">Linked device was removed from the inventory.</div>
          ) : (
            <>
              <div>Name: <span className="text-neutral-200">{linked.name}</span></div>
              {linked.ip && <div>IP: <span className="text-neutral-200">{linked.ip}</span></div>}
              <div>Status: <span className={linked.online === true ? 'text-emerald-400' : linked.online === false ? 'text-rose-400' : 'text-neutral-300'}>
                {linked.online === true ? 'Online' : linked.online === false ? 'Offline' : 'Unknown'}
              </span></div>
            </>
          )}
        </div>
      )}
    </>
  );
}

export default function Inspector({ node, edge, onNodeData, onEdgeData, onDelete, onClose }: Props) {
  if (!node && !edge) return null;

  let title = 'Cable';
  if (node?.type === 'zone') title = 'Floor / Room';
  else if (node?.type === 'note') title = 'Note';
  else if (node?.type === 'equipment') title = EQUIPMENT_BY_KIND[node.data.kind]?.label ?? 'Component';

  return (
    <aside className="w-72 shrink-0 h-full overflow-y-auto border-l border-white/10 bg-neutral-950/95 backdrop-blur p-4 flex flex-col">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-sm font-black uppercase tracking-wider text-neutral-300">{title}</h2>
        <button onClick={onClose} className="text-neutral-500 hover:text-white" title="Close"><X className="w-4 h-4" /></button>
      </div>

      <div className="flex-1">
        {node?.type === 'equipment' && (
          <>
            <label className={labelCls}>Name</label>
            <input className={inputCls} value={node.data.label} onChange={e => onNodeData(node.id, { label: e.target.value })} />
            <label className={labelCls}>Type</label>
            <select className={inputCls} value={node.data.kind} onChange={e => onNodeData(node.id, { kind: e.target.value as EquipmentKind })}>
              {EQUIPMENT.map(e => <option key={e.kind} value={e.kind}>{e.label}</option>)}
            </select>
            <label className={labelCls}>Model</label>
            <input className={inputCls} placeholder="e.g. UniFi U6 Pro" value={node.data.model ?? ''} onChange={e => onNodeData(node.id, { model: e.target.value })} />
            <LinkPicker data={node.data} onChange={patch => onNodeData(node.id, patch)} />
            <label className={labelCls}>Notes</label>
            <textarea className={`${inputCls} min-h-[80px]`} value={node.data.notes ?? ''} onChange={e => onNodeData(node.id, { notes: e.target.value })} />
          </>
        )}

        {node?.type === 'zone' && (
          <>
            <label className={labelCls}>Name</label>
            <input className={inputCls} value={node.data.label} onChange={e => onNodeData(node.id, { label: e.target.value })} />
            <label className={labelCls}>Color</label>
            <div className="flex gap-2">
              {ZONE_COLORS.map(c => (
                <button key={c} onClick={() => onNodeData(node.id, { color: c })}
                  className={`w-7 h-7 rounded-full border-2 ${node.data.color === c ? 'border-white' : 'border-transparent'}`}
                  style={{ background: c }} title={c} />
              ))}
            </div>
            <p className="text-[11px] text-neutral-500 mt-4">Drag the corners to resize. Components dropped inside move with this area. Deleting it keeps its components.</p>
          </>
        )}

        {node?.type === 'note' && (
          <>
            <label className={labelCls}>Text</label>
            <textarea className={`${inputCls} min-h-[120px]`} value={node.data.text} onChange={e => onNodeData(node.id, { text: e.target.value })} />
          </>
        )}

        {edge && (
          <>
            <label className={labelCls}>Cable type</label>
            <select className={inputCls} value={edge.data?.cable ?? 'cat6'} onChange={e => onEdgeData(edge.id, { cable: e.target.value as CableType })}>
              {(Object.keys(CABLES) as CableType[]).map(c => <option key={c} value={c}>{CABLES[c].label}</option>)}
            </select>
            <label className={labelCls}>Label</label>
            <input className={inputCls} placeholder="e.g. 15m through the wall" value={edge.data?.label ?? ''} onChange={e => onEdgeData(edge.id, { label: e.target.value })} />
          </>
        )}
      </div>

      <button onClick={onDelete} className="mt-6 flex items-center justify-center gap-2 text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 border border-rose-500/20 px-3 py-2 rounded-lg text-sm font-semibold transition-colors">
        <Trash2 className="w-4 h-4" /> Delete {node?.type === 'zone' ? 'area' : node?.type === 'note' ? 'note' : node ? 'component' : 'cable'}
      </button>
    </aside>
  );
}
