"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ReactFlow, ReactFlowProvider, Background, BackgroundVariant, Controls, MiniMap,
  ConnectionMode, MarkerType, addEdge, useEdgesState, useNodesState, useReactFlow,
  getNodesBounds, getViewportForBounds,
  type Connection, type Edge, type EdgeChange, type Node, type NodeChange, type OnBeforeDelete,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { toPng } from 'html-to-image';
import { Save, Image as ImageIcon, FileJson, Upload, Plus, Trash2, PanelLeftOpen, Loader2, Info, Pencil } from 'lucide-react';
import { apiFetch } from '@/lib/apiFetch';
import {
  CABLES, EQUIPMENT_BY_KIND, EXPORT_FORMAT, EXPORT_VERSION,
  nextFloor, newId, parseLayout, serializeLayout, sortNodes,
  type AgentInfo, type DeviceLink, type CableData, type CableEdge, type CableType, type LayoutNode, type ScannedDevice,
} from '@/lib/houseLayout';
import { EMPTY_LIVE, LiveDataContext, agentHost, edgeTypes, nodeTypes, type LiveData } from './LayoutNodes';
import DetailsModal from './DetailsModal';
import type { AgentStats } from '@/lib/types';
import Palette, { PALETTE_MIME, type PaletteItem } from './Palette';
import Inspector, { QuickEditDialog } from './Inspector';
import { btn, btnDanger, btnPrimary } from '@/lib/ui';

interface DiagramSummary { id: number; name: string; updatedAt: string }

const LAST_DIAGRAM_KEY = 'house-layout-last-diagram';
const LIVE_REFRESH_MS = 30000;

// Stable references: xyflow re-syncs its store whenever these props change identity.
const DEFAULT_EDGE_OPTIONS = { type: 'cable', markerEnd: { type: MarkerType.ArrowClosed, width: 14, height: 14 } };
const DELETE_KEYS = ['Delete', 'Backspace'];
const SNAP_GRID: [number, number] = [10, 10];
const isValidConnection = (c: Connection | Edge) => c.source !== c.target;
const miniMapColor = (n: Node) =>
  n.type === 'zone' ? `${(n.data as { color: string }).color}55`
  : n.type === 'equipment' ? EQUIPMENT_BY_KIND[(n.data as { kind: string }).kind]?.color ?? '#6366f1'
  : '#facc15';

function Editor() {
  const [nodes, setNodes, onNodesChangeBase] = useNodesState<Node>([]);
  const [edges, setEdges, onEdgesChangeBase] = useEdgesState<Edge>([]);
  const { screenToFlowPosition, getInternalNode, getNodes, fitView } = useReactFlow();
  const wrapperRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [diagrams, setDiagrams] = useState<DiagramSummary[]>([]);
  const [currentId, setCurrentId] = useState<number | null>(null);
  const [name, setName] = useState('My House');
  const [dirty, setDirty] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(true);
  const [cable, setCable] = useState<CableType>('cat6');
  const [selection, setSelection] = useState<{ nodeId?: string; edgeId?: string }>({});
  const [live, setLive] = useState<LiveData>(EMPTY_LIVE);

  const flash = useCallback((text: string, error = false) => {
    setMessage({ text, error });
    setTimeout(() => setMessage(m => (m?.text === text ? null : m)), 3500);
  }, []);

  // ── Live devices / agents ────────────────────────────────────────────────
  const probing = useRef(new Set<number>());
  useEffect(() => {
    let cancelled = false;

    // Each agent is checked on its own, so one slow/unreachable agent doesn't delay the others.
    const probeAgent = (id: number) => {
      if (probing.current.has(id)) return;
      probing.current.add(id);
      apiFetch(`/agents/${id}/stats`)
        .then(async res => ({ ok: res.ok, stats: res.ok ? ((await res.json()) as AgentStats) : null }))
        .catch(() => ({ ok: false, stats: null }))
        .then(probe => {
          probing.current.delete(id);
          if (cancelled) return;
          setLive(l => {
            const agentStatus = new Map(l.agentStatus);
            agentStatus.set(id, { ...probe, checkedAt: Date.now() });
            return { ...l, agentStatus };
          });
        });
    };

    const load = async () => {
      try {
        const [dRes, aRes] = await Promise.all([apiFetch('/scanner/devices'), apiFetch('/agents')]);
        const devices: ScannedDevice[] = dRes.ok ? await dRes.json() : [];
        const agents: AgentInfo[] = aRes.ok ? await aRes.json() : [];
        if (cancelled) return;
        setLive(l => ({ ...l, devices: new Map(devices.map(d => [d.id, d])), agents: new Map(agents.map(a => [a.id, a])) }));
        agents.forEach(a => probeAgent(a.id));
      } catch (err) { console.error('Failed to load live devices', err); }
    };
    load();
    const t = setInterval(load, LIVE_REFRESH_MS);
    return () => { cancelled = true; clearInterval(t); };
  }, []);

  // ── Loading / saving diagrams ────────────────────────────────────────────
  const applyDocument = useCallback((doc: { nodes: LayoutNode[]; edges: CableEdge[] }) => {
    setNodes(doc.nodes as Node[]);
    setEdges(doc.edges as Edge[]);
    setSelection({});
    setTimeout(() => fitView({ padding: 0.15, duration: 300 }), 50);
  }, [setNodes, setEdges, fitView]);

  const loadDiagram = useCallback(async (id: number) => {
    setLoading(true);
    try {
      const res = await apiFetch(`/diagrams/${id}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const d = await res.json();
      setCurrentId(d.id);
      setName(d.name);
      applyDocument(parseLayout(d.data));
      setDirty(false);
      localStorage.setItem(LAST_DIAGRAM_KEY, String(d.id));
    } catch (err) {
      console.error(err);
      flash('Failed to load layout', true);
    } finally {
      setLoading(false);
    }
  }, [applyDocument, flash]);

  const refreshList = useCallback(async () => {
    const res = await apiFetch('/diagrams');
    const list: DiagramSummary[] = res.ok ? await res.json() : [];
    setDiagrams(list);
    return list;
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const list = await refreshList();
        const last = Number(localStorage.getItem(LAST_DIAGRAM_KEY));
        const pick = list.find(d => d.id === last) ?? list[0];
        if (pick) await loadDiagram(pick.id);
      } catch (err) {
        console.error(err);
        flash('Could not reach the API', true);
      } finally {
        setLoading(false);
      }
    })();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const save = useCallback(async () => {
    if (!name.trim()) { flash('Give the layout a name first', true); return; }
    setSaving(true);
    try {
      const body = JSON.stringify({ name: name.trim(), data: serializeLayout(getNodes(), edges) });
      const res = currentId == null
        ? await apiFetch('/diagrams', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body })
        : await apiFetch(`/diagrams/${currentId}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const saved = await res.json();
      setCurrentId(saved.id);
      localStorage.setItem(LAST_DIAGRAM_KEY, String(saved.id));
      setDirty(false);
      await refreshList();
      flash('Layout saved');
    } catch (err) {
      console.error(err);
      flash('Save failed', true);
    } finally {
      setSaving(false);
    }
  }, [name, currentId, edges, getNodes, refreshList, flash]);

  const confirmDiscard = () => !dirty || confirm('You have unsaved changes. Discard them?');

  const newDiagram = () => {
    if (!confirmDiscard()) return;
    setCurrentId(null);
    setName(`Layout ${diagrams.length + 1}`);
    applyDocument({ nodes: [], edges: [] });
    setDirty(false);
  };

  const deleteDiagram = async () => {
    if (currentId == null) { newDiagram(); return; }
    if (!confirm(`Delete layout "${name}"? This cannot be undone.`)) return;
    const res = await apiFetch(`/diagrams/${currentId}`, { method: 'DELETE' });
    if (!res.ok) { flash('Delete failed', true); return; }
    localStorage.removeItem(LAST_DIAGRAM_KEY);
    const list = await refreshList();
    if (list[0]) await loadDiagram(list[0].id);
    else { setCurrentId(null); setName('My House'); applyDocument({ nodes: [], edges: [] }); setDirty(false); }
  };

  // Ctrl/Cmd+S saves; warn before leaving with unsaved edits.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(); }
    };
    const onUnload = (e: BeforeUnloadEvent) => { if (dirty) e.preventDefault(); };
    window.addEventListener('keydown', onKey);
    window.addEventListener('beforeunload', onUnload);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('beforeunload', onUnload); };
  }, [save, dirty]);

  // ── Change tracking ──────────────────────────────────────────────────────
  const onNodesChange = useCallback((changes: NodeChange[]) => {
    onNodesChangeBase(changes);
    // Selection and initial measuring are not edits; resizing a zone is.
    if (changes.some(c => c.type !== 'select' && !(c.type === 'dimensions' && !c.resizing))) setDirty(true);
  }, [onNodesChangeBase]);

  const onEdgesChange = useCallback((changes: EdgeChange[]) => {
    onEdgesChangeBase(changes);
    if (changes.some(c => c.type !== 'select')) setDirty(true);
  }, [onEdgesChangeBase]);

  const onConnect = useCallback((params: Connection) => {
    setEdges(eds => addEdge({ ...params, id: newId('cable'), type: 'cable', data: { cable } satisfies CableData }, eds));
    setDirty(true);
  }, [setEdges, cable]);

  // ── Zones: nesting components inside floors / rooms ──────────────────────
  /** The smallest zone containing an absolute flow point (zones are always top-level). */
  const zoneAt = useCallback((p: { x: number; y: number }, nodeList: Node[]) => {
    let best: Node | null = null;
    let bestArea = Infinity;
    for (const z of nodeList) {
      if (z.type !== 'zone') continue;
      const w = z.width ?? z.measured?.width ?? 0;
      const h = z.height ?? z.measured?.height ?? 0;
      if (p.x >= z.position.x && p.x <= z.position.x + w && p.y >= z.position.y && p.y <= z.position.y + h && w * h < bestArea) {
        best = z; bestArea = w * h;
      }
    }
    return best;
  }, []);

  /** Re-home a node under whichever zone now contains it, keeping it visually in place. */
  const reparent = useCallback((list: Node[], movedIds: string[]) => {
    let changed = false;
    const next = list.map(n => {
      if (!movedIds.includes(n.id) || n.type === 'zone') return n;
      const abs = getInternalNode(n.id)?.internals.positionAbsolute ?? n.position;
      const w = n.measured?.width ?? 180, h = n.measured?.height ?? 60;
      const zone = zoneAt({ x: abs.x + w / 2, y: abs.y + h / 2 }, list);
      if ((zone?.id ?? undefined) === n.parentId) return n;
      changed = true;
      const position = zone ? { x: abs.x - zone.position.x, y: abs.y - zone.position.y } : { x: abs.x, y: abs.y };
      return { ...n, parentId: zone?.id, position };
    });
    return changed ? sortNodes(next) : list;
  }, [getInternalNode, zoneAt]);

  const onNodeDragStop = useCallback((_: unknown, __: Node, dragged: Node[]) => {
    setNodes(list => reparent(list, dragged.map(d => d.id)));
  }, [setNodes, reparent]);

  // Deleting a zone keeps its components: lift them out to absolute positions first.
  const onBeforeDelete: OnBeforeDelete = useCallback(async ({ nodes: delNodes, edges: delEdges }) => {
    const zoneIds = new Set(delNodes.filter(n => n.type === 'zone').map(n => n.id));
    if (zoneIds.size === 0) return true;
    const keep = new Set(delNodes.filter(n => n.parentId && zoneIds.has(n.parentId) && !n.selected).map(n => n.id));
    if (keep.size > 0) {
      setNodes(list => list.map(n => {
        if (!keep.has(n.id)) return n;
        const parent = list.find(p => p.id === n.parentId);
        return { ...n, parentId: undefined, position: { x: n.position.x + (parent?.position.x ?? 0), y: n.position.y + (parent?.position.y ?? 0) } };
      }));
    }
    const removed = new Set(delNodes.filter(n => !keep.has(n.id)).map(n => n.id));
    return {
      nodes: delNodes.filter(n => removed.has(n.id)),
      edges: delEdges.filter(e => e.selected || removed.has(e.source) || removed.has(e.target)),
    };
  }, [setNodes]);

  // ── Adding from the palette ──────────────────────────────────────────────
  const addItem = useCallback((item: PaletteItem, at?: { x: number; y: number }) => {
    let pos = at;
    if (!pos) {
      const r = wrapperRef.current?.getBoundingClientRect();
      pos = screenToFlowPosition({ x: (r?.left ?? 0) + (r?.width ?? 0) / 2, y: (r?.top ?? 0) + (r?.height ?? 0) / 2 });
    }
    let node: Node;
    if (item.type === 'zone') {
      node = { id: newId('zone'), type: 'zone', position: pos, width: 600, height: 240, data: { label: 'New Area', color: '#64748b' } };
    } else if (item.type === 'note') {
      node = { id: newId('note'), type: 'note', position: { x: pos.x - 90, y: pos.y - 24 }, data: { text: 'Note' } };
    } else {
      const spec = EQUIPMENT_BY_KIND[item.kind];
      node = { id: newId('eq'), type: 'equipment', position: { x: pos.x - 90, y: pos.y - 28 }, data: { kind: item.kind, label: spec.label } };
    }

    setNodes(list => {
      const all = list.map(n => ({ ...n, selected: false }));
      if (node.type !== 'zone') {
        const zone = zoneAt(pos!, all);
        if (zone) node = { ...node, parentId: zone.id, position: { x: node.position.x - zone.position.x, y: node.position.y - zone.position.y } };
      }
      return sortNodes([...all, { ...node, selected: true }]);
    });
    setSelection({ nodeId: node.id });
    setDirty(true);
  }, [screenToFlowPosition, setNodes, zoneAt]);

  const addFloor = () => {
    const r = wrapperRef.current?.getBoundingClientRect();
    const fallback = screenToFlowPosition({ x: (r?.left ?? 0) + 80, y: (r?.top ?? 0) + 60 });
    const floor = nextFloor(getNodes(), fallback);
    setNodes(list => sortNodes([...list.map(n => ({ ...n, selected: false })), { ...floor, selected: true }]));
    setSelection({ nodeId: floor.id });
    setDirty(true);
    setTimeout(() => fitView({ padding: 0.15, duration: 300 }), 50);
  };

  const onDragOver = (e: React.DragEvent) => {
    if (e.dataTransfer.types.includes(PALETTE_MIME)) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; }
  };
  const onDrop = (e: React.DragEvent) => {
    const raw = e.dataTransfer.getData(PALETTE_MIME);
    if (!raw) return;
    e.preventDefault();
    try { addItem(JSON.parse(raw) as PaletteItem, screenToFlowPosition({ x: e.clientX, y: e.clientY })); } catch { /* ignore */ }
  };

  const onSelectionChange = useCallback(({ nodes: sn, edges: se }: { nodes: Node[]; edges: Edge[] }) => {
    const next = sn.length === 1 && se.length === 0 ? { nodeId: sn[0].id }
      : se.length === 1 && sn.length === 0 ? { edgeId: se[0].id }
      : {};
    // Bail out when nothing changed so React doesn't re-render (and re-notify) in a loop.
    setSelection(cur => (cur.nodeId === (next as { nodeId?: string }).nodeId && cur.edgeId === (next as { edgeId?: string }).edgeId ? cur : next));
  }, []);

  // ── Inspector edits ──────────────────────────────────────────────────────
  const updateNodeData = useCallback((id: string, patch: Record<string, unknown>) => {
    setNodes(list => list.map(n => (n.id === id ? { ...n, data: { ...n.data, ...patch } } : n)));
    setDirty(true);
  }, [setNodes]);

  const updateEdgeData = useCallback((id: string, patch: Partial<CableData>) => {
    setEdges(list => list.map(e => (e.id === id ? { ...e, data: { ...e.data, ...patch } } : e)));
    setDirty(true);
  }, [setEdges]);

  const { deleteElements } = useReactFlow();
  const deleteTarget = (target: { nodeId?: string; edgeId?: string }) => {
    if (target.nodeId) deleteElements({ nodes: [{ id: target.nodeId }] });
    else if (target.edgeId) deleteElements({ edges: [{ id: target.edgeId }] });
    setSelection({});
    setQuickEdit(null);
  };

  // Double-click opens the same fields in a dialog, for quick edits without the side panel.
  const [quickEdit, setQuickEdit] = useState<{ nodeId?: string; edgeId?: string } | null>(null);
  const onNodeDoubleClick = useCallback((_: React.MouseEvent, node: Node) => setQuickEdit({ nodeId: node.id }), []);
  const onEdgeDoubleClick = useCallback((_: React.MouseEvent, edge: Edge) => setQuickEdit({ edgeId: edge.id }), []);
  const closeQuickEdit = useCallback(() => setQuickEdit(null), []);

  // Right-click menu: details of the linked real device, quick edit, delete.
  const [menu, setMenu] = useState<{ x: number; y: number; nodeId?: string; edgeId?: string } | null>(null);
  const [details, setDetails] = useState<{ link: DeviceLink; title: string } | null>(null);
  const onNodeContextMenu = useCallback((e: React.MouseEvent, node: Node) => {
    e.preventDefault();
    setMenu({ x: e.clientX, y: e.clientY, nodeId: node.id });
  }, []);
  const onEdgeContextMenu = useCallback((e: React.MouseEvent, edge: Edge) => {
    e.preventDefault();
    setMenu({ x: e.clientX, y: e.clientY, edgeId: edge.id });
  }, []);
  const closeMenu = useCallback(() => setMenu(null), []);
  const closeDetails = useCallback(() => setDetails(null), []);
  useEffect(() => {
    if (!menu) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenu(null); };
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', closeMenu);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('resize', closeMenu); };
  }, [menu, closeMenu]);
  const menuNode = menu?.nodeId ? (nodes.find(n => n.id === menu.nodeId) as LayoutNode | undefined) ?? null : null;
  const menuLink = menuNode?.type === 'equipment' ? menuNode.data.link : undefined;
  const quickNode = quickEdit?.nodeId ? (nodes.find(n => n.id === quickEdit.nodeId) as LayoutNode | undefined) ?? null : null;
  const quickEdge = quickEdit?.edgeId ? (edges.find(e => e.id === quickEdit.edgeId) as CableEdge | undefined) ?? null : null;

  const selectedNode = useMemo(() => (selection.nodeId ? (nodes.find(n => n.id === selection.nodeId) as LayoutNode | undefined) ?? null : null), [nodes, selection.nodeId]);
  const selectedEdge = useMemo(() => (selection.edgeId ? (edges.find(e => e.id === selection.edgeId) as CableEdge | undefined) ?? null : null), [edges, selection.edgeId]);

  // ── Export / import ──────────────────────────────────────────────────────
  const fileBase = () => `${name.trim().replace(/[^a-z0-9-_]+/gi, '-').toLowerCase() || 'house-layout'}-${new Date().toISOString().split('T')[0]}`;

  const download = (href: string, filename: string) => {
    const a = document.createElement('a');
    a.href = href; a.download = filename; a.click();
  };

  const exportPng = async () => {
    const all = getNodes();
    if (all.length === 0) { flash('Nothing to export yet', true); return; }
    const bounds = getNodesBounds(all);
    const padding = 120;
    const width = bounds.width + padding * 2;
    const height = bounds.height + padding * 2;
    const vp = getViewportForBounds(bounds, width, height, 0.5, 2, 0);
    const el = wrapperRef.current?.querySelector('.react-flow__viewport') as HTMLElement | null;
    if (!el) return;
    try {
      const url = await toPng(el, {
        backgroundColor: '#0a0a0a', width, height,
        style: { width: `${width}px`, height: `${height}px`, transform: `translate(${vp.x}px, ${vp.y}px) scale(${vp.zoom})` },
        // Leave editing affordances (connection dots, resize handles) out of the picture.
        filter: (n) => !(n instanceof HTMLElement && (n.classList.contains('react-flow__handle') || n.classList.contains('react-flow__resize-control'))),
      });
      download(url, `${fileBase()}.png`);
    } catch (err) {
      console.error(err);
      flash('PNG export failed', true);
    }
  };

  const exportJson = () => {
    const doc = serializeLayout(getNodes(), edges);
    // Resolve links to real hardware so the file is useful on its own (and re-linkable by MAC on import).
    const linked = doc.nodes.flatMap((n): Record<string, unknown>[] => {
      if (n.type !== 'equipment' || !n.data.link) return [];
      const l = n.data.link;
      if (l.kind === 'device') {
        const d = live.devices.get(l.id);
        return [{ nodeId: n.id, kind: l.kind, id: l.id, hostName: d?.hostName, ipAddress: d?.ipAddress, macAddress: d?.macAddress ?? l.mac, status: d?.status }];
      }
      const a = live.agents.get(l.id);
      return [{ nodeId: n.id, kind: l.kind, id: l.id, name: a?.name, host: a ? agentHost(a) : undefined }];
    });
    const out = {
      format: EXPORT_FORMAT, version: EXPORT_VERSION, name, exportedAt: new Date().toISOString(),
      cableTypes: Object.fromEntries(Object.entries(CABLES).map(([k, v]) => [k, v.label])),
      ...doc,
      linkedDevices: linked,
    };
    const blob = new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    download(url, `${fileBase()}.json`);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const importJson = async (file: File) => {
    if (!confirmDiscard()) return;
    try {
      const raw = JSON.parse(await file.text());
      const doc = parseLayout(raw);
      // Device ids differ between installs; re-match links by MAC address where we can.
      const byMac = new Map([...live.devices.values()].filter(d => d.macAddress).map(d => [d.macAddress.toLowerCase(), d]));
      for (const n of doc.nodes) {
        if (n.type !== 'equipment' || n.data.link?.kind !== 'device' || !n.data.link.mac) continue;
        const match = byMac.get(n.data.link.mac.toLowerCase());
        if (match) n.data.link = { ...n.data.link, id: match.id };
      }
      applyDocument(doc);
      if (typeof raw.name === 'string' && raw.name.trim()) setName(raw.name.trim());
      setDirty(true);
      flash(`Imported ${doc.nodes.length} components and ${doc.edges.length} cables — click Save to keep them`);
    } catch (err) {
      flash(`Import failed: ${err instanceof Error ? err.message : 'invalid file'}`, true);
    }
  };

  // ── Render ───────────────────────────────────────────────────────────────

  return (
    <LiveDataContext.Provider value={live}>
      <div className="flex flex-col h-full">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center gap-2 px-4 py-2.5 border-b border-white/10 bg-black/40 shrink-0">
          <select
            value={currentId ?? ''}
            onChange={e => { if (e.target.value && confirmDiscard()) loadDiagram(Number(e.target.value)); }}
            className="bg-black/50 border border-white/10 rounded-lg px-2 py-2 text-xs text-white outline-none max-w-[160px]"
            title="Saved layouts"
          >
            {currentId == null && <option value="">(unsaved)</option>}
            {diagrams.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
          <input
            value={name}
            onChange={e => { setName(e.target.value); setDirty(true); }}
            className="bg-black/50 border border-white/10 rounded-lg px-3 py-2 text-xs text-white outline-none focus:border-indigo-500 w-40"
            placeholder="Layout name"
            title="Layout name"
          />
          <button onClick={newDiagram} className={btn} title="Start a new empty layout"><Plus className="w-3.5 h-3.5" /> New</button>
          <button onClick={deleteDiagram} className={`${btnDanger} !px-2`} title="Delete this layout"><Trash2 className="w-3.5 h-3.5" /></button>
          <div className="w-px h-6 bg-white/10 mx-1" />
          <button onClick={save} disabled={saving} className={btnPrimary}>
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />} Save{dirty ? ' *' : ''}
          </button>
          <button onClick={exportPng} className={btn}><ImageIcon className="w-3.5 h-3.5" /> PNG</button>
          <button onClick={exportJson} className={btn}><FileJson className="w-3.5 h-3.5" /> JSON</button>
          <button onClick={() => fileInputRef.current?.click()} className={btn}><Upload className="w-3.5 h-3.5" /> Import</button>
          <input ref={fileInputRef} type="file" accept="application/json,.json" className="hidden"
            onChange={e => { const f = e.target.files?.[0]; if (f) importJson(f); e.target.value = ''; }} />
          {message && (
            <span className={`ml-auto text-xs font-semibold ${message.error ? 'text-rose-400' : 'text-emerald-400'}`}>{message.text}</span>
          )}
        </div>

        <div className="flex flex-1 min-h-0">
          {paletteOpen && (
            <Palette onAdd={item => addItem(item)} onAddFloor={addFloor} cable={cable} onCableChange={setCable} onClose={() => setPaletteOpen(false)} />
          )}

          <div ref={wrapperRef} className="flex-1 relative min-w-0" onDragOver={onDragOver} onDrop={onDrop}>
            {!paletteOpen && (
              <button onClick={() => setPaletteOpen(true)} className="absolute top-3 left-3 z-10 p-2 rounded-lg bg-neutral-900 border border-white/10 text-neutral-300 hover:text-white" title="Show components drawer">
                <PanelLeftOpen className="w-4 h-4" />
              </button>
            )}
            {loading ? (
              <div className="absolute inset-0 flex items-center justify-center text-neutral-500 font-semibold">
                <Loader2 className="w-5 h-5 animate-spin mr-2" /> Loading layout…
              </div>
            ) : (
              <ReactFlow
                nodes={nodes}
                edges={edges}
                nodeTypes={nodeTypes}
                edgeTypes={edgeTypes}
                onNodesChange={onNodesChange}
                onEdgesChange={onEdgesChange}
                onConnect={onConnect}
                onNodeDragStop={onNodeDragStop}
                onNodeDoubleClick={onNodeDoubleClick}
                onEdgeDoubleClick={onEdgeDoubleClick}
                onNodeContextMenu={onNodeContextMenu}
                onEdgeContextMenu={onEdgeContextMenu}
                onPaneClick={closeMenu}
                onMoveStart={closeMenu}
                zoomOnDoubleClick={false}
                onBeforeDelete={onBeforeDelete}
                onSelectionChange={onSelectionChange}
                isValidConnection={isValidConnection}
                connectionMode={ConnectionMode.Loose}
                defaultEdgeOptions={DEFAULT_EDGE_OPTIONS}
                deleteKeyCode={DELETE_KEYS}
                snapToGrid
                snapGrid={SNAP_GRID}
                colorMode="dark"
                minZoom={0.1}
                maxZoom={3}
                fitView
                className="bg-neutral-950"
              >
                <Background variant={BackgroundVariant.Lines} gap={40} color="#ffffff08" />
                <Controls className="bg-black/80 border-white/10" />
                <MiniMap className="bg-black/50 border-white/5 rounded-xl overflow-hidden" maskColor="rgba(0,0,0,0.8)"
                  nodeColor={miniMapColor} />
                {nodes.length === 0 && (
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                    <div className="text-center text-neutral-500 max-w-sm">
                      <p className="font-bold text-neutral-300 mb-2">Draw your house network</p>
                      <p className="text-sm">Start with <span className="text-amber-300">Add floor</span> in the drawer (once per floor), then drag in your dish, routers, switches and access points and connect them with cables.</p>
                    </div>
                  </div>
                )}
              </ReactFlow>
            )}
          </div>

          <Inspector
            node={selectedNode}
            edge={selectedEdge}
            onNodeData={updateNodeData}
            onEdgeData={updateEdgeData}
            onDelete={() => deleteTarget(selection)}
            onClose={() => { setSelection({}); setNodes(l => l.map(n => (n.selected ? { ...n, selected: false } : n))); setEdges(l => l.map(e => (e.selected ? { ...e, selected: false } : e))); }}
          />
        </div>
      </div>

      {menu && (
        <>
          {/* Click-away layer; right-clicking it also just closes the menu. */}
          <div className="fixed inset-0 z-[90]" onMouseDown={closeMenu} onContextMenu={e => { e.preventDefault(); closeMenu(); }} />
          <div
            className="fixed z-[91] min-w-[190px] py-1 rounded-xl border border-white/10 bg-neutral-900/95 backdrop-blur shadow-2xl text-sm"
            style={{ left: Math.min(menu.x, window.innerWidth - 200), top: Math.min(menu.y, window.innerHeight - 140) }}
            role="menu"
          >
            {menu.nodeId && menuNode?.type === 'equipment' && (
              <button
                role="menuitem"
                disabled={!menuLink}
                onClick={() => { if (menuLink) setDetails({ link: menuLink, title: menuNode.data.label }); closeMenu(); }}
                className="w-full flex items-center gap-2 px-3 py-2 text-left text-neutral-200 hover:bg-white/5 disabled:text-neutral-600 disabled:hover:bg-transparent"
                title={menuLink ? undefined : 'Link this component to a real device first'}
              >
                <Info className="w-3.5 h-3.5" /> Details{!menuLink && <span className="ml-auto text-[10px]">not linked</span>}
              </button>
            )}
            <button role="menuitem" onClick={() => { setQuickEdit(menu.nodeId ? { nodeId: menu.nodeId } : { edgeId: menu.edgeId }); closeMenu(); }}
              className="w-full flex items-center gap-2 px-3 py-2 text-left text-neutral-200 hover:bg-white/5">
              <Pencil className="w-3.5 h-3.5" /> Edit
            </button>
            <div className="my-1 border-t border-white/5" />
            <button role="menuitem" onClick={() => { deleteTarget(menu); closeMenu(); }}
              className="w-full flex items-center gap-2 px-3 py-2 text-left text-rose-400 hover:bg-rose-500/10">
              <Trash2 className="w-3.5 h-3.5" /> Delete
            </button>
          </div>
        </>
      )}

      {details && <DetailsModal link={details.link} title={details.title} onClose={closeDetails} />}

      {quickEdit && (
        <QuickEditDialog
          node={quickNode}
          edge={quickEdge}
          onNodeData={updateNodeData}
          onEdgeData={updateEdgeData}
          onDelete={() => deleteTarget(quickEdit)}
          onClose={closeQuickEdit}
        />
      )}
    </LiveDataContext.Provider>
  );
}

export default function HouseLayoutEditor() {
  return (
    <ReactFlowProvider>
      <Editor />
    </ReactFlowProvider>
  );
}
