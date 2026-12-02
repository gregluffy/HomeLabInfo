"use client";

import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Trash2, X, Search, ChevronDown, Check, Link2, Server } from 'lucide-react';
import {
  CABLES, EQUIPMENT, EQUIPMENT_BY_KIND, ZONE_COLORS,
  type CableData, type CableEdge, type CableType, type DeviceLink, type EquipmentData,
  type EquipmentKind, type LayoutNode, type NoteData, type ZoneData,
} from '@/lib/houseLayout';
import { btnDanger, btnPrimary } from '@/lib/ui';
import { LiveDataContext, agentHost, useLinkedInfo } from './LayoutNodes';

const inputCls = 'w-full bg-black/50 border border-white/10 rounded-lg px-3 py-2 text-sm text-white outline-none focus:border-indigo-500 transition-colors';
const labelCls = 'block text-[11px] font-semibold uppercase tracking-wider text-neutral-400 mb-1.5 mt-4 first:mt-0';

export interface EditorProps {
  node: LayoutNode | null;
  edge: CableEdge | null;
  onNodeData: (id: string, patch: Partial<EquipmentData & ZoneData & NoteData>) => void;
  onEdgeData: (id: string, patch: Partial<CableData>) => void;
}

export function editorTitle(node: LayoutNode | null) {
  if (!node) return 'Cable';
  if (node.type === 'zone') return 'Floor / Room';
  if (node.type === 'note') return 'Note';
  return EQUIPMENT_BY_KIND[node.data.kind]?.label ?? 'Component';
}

function deleteLabel(node: LayoutNode | null) {
  if (!node) return 'Delete cable';
  if (node.type === 'zone') return 'Delete area';
  if (node.type === 'note') return 'Delete note';
  return 'Delete component';
}

// ── Searchable device picker ────────────────────────────────────────────────

interface PickerOption {
  value: string; // "device:12" | "agent:3"
  group: 'Scanned devices' | 'VM agents';
  name: string;
  detail: string; // IP / host
  search: string; // lowercased haystack: name, IP, MAC
  online?: boolean;
}

function DevicePicker({ data, onChange }: { data: EquipmentData; onChange: (patch: Partial<EquipmentData>) => void }) {
  const live = useContext(LiveDataContext);
  const linked = useLinkedInfo(data.link);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const value = data.link ? `${data.link.kind}:${data.link.id}` : '';

  const options = useMemo<PickerOption[]>(() => {
    const agents: PickerOption[] = [...live.agents.values()].map(a => {
      const host = agentHost(a) ?? a.endpointUrl;
      return { value: `agent:${a.id}`, group: 'VM agents', name: a.name, detail: host, search: `${a.name} ${host}`.toLowerCase() };
    });
    const devices: PickerOption[] = [...live.devices.values()]
      .map(d => ({
        value: `device:${d.id}`,
        group: 'Scanned devices' as const,
        name: d.hostName || d.macAddress || 'Unknown',
        detail: d.ipAddress || 'No IP yet',
        search: `${d.hostName} ${d.ipAddress} ${d.macAddress}`.toLowerCase(),
        online: d.status === 'Online',
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
    return [...agents, ...devices];
  }, [live]);

  const filtered = useMemo(() => {
    const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
    return terms.length ? options.filter(o => terms.every(t => o.search.includes(t))) : options;
  }, [options, query]);

  useEffect(() => { if (open) searchRef.current?.focus(); }, [open]);
  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  const choose = (v: string) => {
    setOpen(false);
    setQuery('');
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
    if (name && name !== 'Unknown' && EQUIPMENT.some(e => e.label === data.label)) patch.label = name;
    onChange(patch);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(i => Math.min(i + 1, filtered.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(i => Math.max(i - 1, 0)); }
    else if (e.key === 'Enter') { e.preventDefault(); if (filtered[active]) choose(filtered[active].value); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setOpen(false); }
  };

  const current = options.find(o => o.value === value);

  return (
    <>
      <label className={labelCls}>Real device</label>
      <button
        type="button"
        onClick={() => { setOpen(o => !o); setActive(0); }}
        className={`${inputCls} flex items-center gap-2 text-left ${open ? '!border-indigo-500' : ''}`}
      >
        {current ? (
          <>
            {current.group === 'VM agents'
              ? <Server className="w-3.5 h-3.5 shrink-0 text-indigo-400" />
              : <span className={`w-2 h-2 rounded-full shrink-0 ${current.online ? 'bg-emerald-400' : 'bg-rose-500'}`} />}
            <span className="truncate flex-1">{current.name}</span>
            <span className="text-[11px] font-mono text-neutral-500 shrink-0">{current.detail}</span>
          </>
        ) : (
          <span className="flex-1 text-neutral-500">{data.link ? 'Linked device was removed' : 'Not linked'}</span>
        )}
        <ChevronDown className={`w-4 h-4 shrink-0 text-neutral-500 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="mt-1.5 rounded-lg border border-white/10 bg-neutral-900 shadow-2xl overflow-hidden" onKeyDown={onKeyDown}>
          <div className="flex items-center gap-2 px-3 border-b border-white/10">
            <Search className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
            <input
              ref={searchRef}
              value={query}
              onChange={e => { setQuery(e.target.value); setActive(0); }}
              placeholder={`Search ${options.length} devices by name, IP or MAC`}
              className="w-full bg-transparent py-2 text-sm text-white placeholder-neutral-500 outline-none"
            />
          </div>
          <div ref={listRef} className="max-h-64 overflow-y-auto py-1" role="listbox">
            {data.link && !query && (
              <button type="button" onClick={() => choose('')} className="w-full text-left px-3 py-1.5 text-xs text-neutral-400 hover:bg-white/5 hover:text-white">
                Unlink
              </button>
            )}
            {filtered.length === 0 && <div className="px-3 py-3 text-xs text-neutral-500">No devices match &quot;{query}&quot;.</div>}
            {filtered.map((o, i) => (
              <div key={o.value}>
                {(i === 0 || filtered[i - 1].group !== o.group) && (
                  <div className="px-3 pt-2 pb-1 text-[10px] font-bold uppercase tracking-widest text-neutral-500">{o.group}</div>
                )}
                <button
                  type="button"
                  data-index={i}
                  role="option"
                  aria-selected={o.value === value}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => choose(o.value)}
                  className={`w-full flex items-center gap-2 px-3 py-1.5 text-left text-sm ${i === active ? 'bg-indigo-500/20 text-white' : 'text-neutral-200'}`}
                >
                  {o.group === 'VM agents'
                    ? <Server className="w-3.5 h-3.5 shrink-0 text-indigo-400" />
                    : <span className={`w-2 h-2 rounded-full shrink-0 ${o.online ? 'bg-emerald-400' : 'bg-rose-500'}`} />}
                  <span className="truncate flex-1" title={o.name}>{o.name}</span>
                  <span className="text-[11px] font-mono text-neutral-500 shrink-0">{o.detail}</span>
                  {o.value === value && <Check className="w-3.5 h-3.5 shrink-0 text-indigo-400" />}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {linked && !open && (
        <div className="mt-2 text-[11px] font-mono rounded-lg bg-black/40 border border-white/5 p-2 text-neutral-400 space-y-0.5">
          {'missing' in linked ? (
            <div className="text-amber-400">Linked device was removed from the inventory.</div>
          ) : (
            <>
              <div className="flex items-center gap-1.5"><Link2 className="w-3 h-3" /> <span className="text-neutral-200 truncate">{linked.name}</span></div>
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

// ── Fields shared by the side panel and the double-click dialog ─────────────

export function EditorFields({ node, edge, onNodeData, onEdgeData, autoFocus }: EditorProps & { autoFocus?: boolean }) {
  const nameRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (autoFocus) { nameRef.current?.focus(); nameRef.current?.select(); }
  }, [autoFocus]);

  if (node?.type === 'equipment') return (
    <>
      <label className={labelCls}>Name</label>
      <input ref={nameRef} className={inputCls} value={node.data.label} onChange={e => onNodeData(node.id, { label: e.target.value })} />
      <label className={labelCls}>Type</label>
      <select className={inputCls} value={node.data.kind} onChange={e => onNodeData(node.id, { kind: e.target.value as EquipmentKind })}>
        {EQUIPMENT.map(e => <option key={e.kind} value={e.kind}>{e.label}</option>)}
      </select>
      <label className={labelCls}>Model</label>
      <input className={inputCls} placeholder="e.g. UniFi U6 Pro" value={node.data.model ?? ''} onChange={e => onNodeData(node.id, { model: e.target.value })} />
      <DevicePicker data={node.data} onChange={patch => onNodeData(node.id, patch)} />
      <label className={labelCls}>Notes</label>
      <textarea className={`${inputCls} min-h-[80px]`} value={node.data.notes ?? ''} onChange={e => onNodeData(node.id, { notes: e.target.value })} />
    </>
  );

  if (node?.type === 'zone') return (
    <>
      <label className={labelCls}>Name</label>
      <input ref={nameRef} className={inputCls} value={node.data.label} onChange={e => onNodeData(node.id, { label: e.target.value })} />
      <label className={labelCls}>Color</label>
      <div className="flex gap-2">
        {ZONE_COLORS.map(c => (
          <button key={c} type="button" onClick={() => onNodeData(node.id, { color: c })}
            className={`w-7 h-7 rounded-full border-2 ${node.data.color === c ? 'border-white' : 'border-transparent'}`}
            style={{ background: c }} title={c} />
        ))}
      </div>
      <p className="text-[11px] text-neutral-500 mt-4">Drag the corners to resize. Components dropped inside move with this area. Deleting it keeps its components.</p>
    </>
  );

  if (node?.type === 'note') return (
    <>
      <label className={labelCls}>Text</label>
      <textarea className={`${inputCls} min-h-[120px]`} value={node.data.text} onChange={e => onNodeData(node.id, { text: e.target.value })} autoFocus={autoFocus} />
    </>
  );

  if (edge) return (
    <>
      <label className={labelCls}>Cable type</label>
      <select className={inputCls} value={edge.data?.cable ?? 'cat6'} onChange={e => onEdgeData(edge.id, { cable: e.target.value as CableType })}>
        {(Object.keys(CABLES) as CableType[]).map(c => <option key={c} value={c}>{CABLES[c].label}</option>)}
      </select>
      <label className={labelCls}>Label</label>
      <input ref={nameRef} className={inputCls} placeholder="e.g. 15m through the wall" value={edge.data?.label ?? ''} onChange={e => onEdgeData(edge.id, { label: e.target.value })} />
    </>
  );

  return null;
}

// ── Side panel ──────────────────────────────────────────────────────────────

export default function Inspector({ onDelete, onClose, ...props }: EditorProps & { onDelete: () => void; onClose: () => void }) {
  if (!props.node && !props.edge) return null;
  return (
    <aside className="w-72 shrink-0 h-full overflow-y-auto border-l border-white/10 bg-neutral-950/95 backdrop-blur p-4 flex flex-col">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-sm font-black uppercase tracking-wider text-neutral-300">{editorTitle(props.node)}</h2>
        <button onClick={onClose} className="text-neutral-500 hover:text-white" title="Close"><X className="w-4 h-4" /></button>
      </div>
      <div className="flex-1">
        <EditorFields {...props} />
      </div>
      <button onClick={onDelete} className={`${btnDanger} mt-6 w-full`}>
        <Trash2 className="w-3.5 h-3.5" /> {deleteLabel(props.node)}
      </button>
    </aside>
  );
}

// ── Double-click quick edit dialog ──────────────────────────────────────────

export function QuickEditDialog({ onDelete, onClose, ...props }: EditorProps & { onDelete: () => void; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  if ((!props.node && !props.edge) || typeof document === 'undefined') return null;

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="bg-neutral-900 border border-white/10 rounded-2xl w-full max-w-md shadow-2xl flex flex-col max-h-[90vh]">
        <div className="flex justify-between items-center px-5 py-4 border-b border-white/10">
          <h3 className="font-bold text-white">Edit {editorTitle(props.node)}</h3>
          <button onClick={onClose} className="text-neutral-400 hover:text-white" title="Close"><X className="w-4 h-4" /></button>
        </div>
        <form className="px-5 py-4 overflow-y-auto" onSubmit={e => { e.preventDefault(); onClose(); }}>
          <EditorFields {...props} autoFocus />
          {/* Enter in a text field closes the dialog; changes apply as you type. */}
          <button type="submit" className="hidden" aria-hidden tabIndex={-1} />
        </form>
        <div className="flex justify-between items-center px-5 py-4 border-t border-white/10">
          <button onClick={onDelete} className={btnDanger}><Trash2 className="w-3.5 h-3.5" /> {deleteLabel(props.node)}</button>
          <button onClick={onClose} className={btnPrimary}><Check className="w-3.5 h-3.5" /> Done</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
