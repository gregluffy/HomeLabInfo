import type { Edge, Node } from '@xyflow/react';
import {
  SatelliteDish, Router, Network, Wifi, Server, HardDrive, Monitor, Laptop, Tv, Cctv,
  Lightbulb, Smartphone, Printer, BatteryCharging, Shield, Cpu, Plug, Gamepad2, Antenna,
  type LucideIcon,
} from 'lucide-react';

// ── Equipment catalog ──────────────────────────────────────────────────────

export type EquipmentKind =
  | 'satellite' | 'modem' | 'router' | 'firewall' | 'switch' | 'ap' | 'patch'
  | 'server' | 'nas' | 'minipc' | 'pc' | 'laptop' | 'tv' | 'console'
  | 'camera' | 'iot' | 'phone' | 'printer' | 'ups';

export interface EquipmentSpec {
  kind: EquipmentKind;
  label: string;
  icon: LucideIcon;
  color: string; // accent color (hex)
  category: 'Internet' | 'Network' | 'Compute' | 'Endpoints' | 'Power';
}

export const EQUIPMENT: EquipmentSpec[] = [
  { kind: 'satellite', label: 'Satellite Dish', icon: SatelliteDish,  color: '#f59e0b', category: 'Internet' },
  { kind: 'modem',     label: 'Modem / ONT',    icon: Antenna,        color: '#f59e0b', category: 'Internet' },
  { kind: 'router',    label: 'Router',         icon: Router,         color: '#10b981', category: 'Network' },
  { kind: 'firewall',  label: 'Firewall',       icon: Shield,         color: '#ef4444', category: 'Network' },
  { kind: 'switch',    label: 'Switch',         icon: Network,        color: '#3b82f6', category: 'Network' },
  { kind: 'ap',        label: 'Access Point',   icon: Wifi,           color: '#06b6d4', category: 'Network' },
  { kind: 'patch',     label: 'Wall Port / Patch', icon: Plug,        color: '#a3a3a3', category: 'Network' },
  { kind: 'server',    label: 'Server',         icon: Server,         color: '#6366f1', category: 'Compute' },
  { kind: 'nas',       label: 'NAS',            icon: HardDrive,      color: '#8b5cf6', category: 'Compute' },
  { kind: 'minipc',    label: 'Mini PC / SBC',  icon: Cpu,            color: '#8b5cf6', category: 'Compute' },
  { kind: 'pc',        label: 'Desktop PC',     icon: Monitor,        color: '#64748b', category: 'Endpoints' },
  { kind: 'laptop',    label: 'Laptop',         icon: Laptop,         color: '#64748b', category: 'Endpoints' },
  { kind: 'tv',        label: 'TV / Media',     icon: Tv,             color: '#ec4899', category: 'Endpoints' },
  { kind: 'console',   label: 'Game Console',   icon: Gamepad2,       color: '#ec4899', category: 'Endpoints' },
  { kind: 'camera',    label: 'Camera',         icon: Cctv,           color: '#f97316', category: 'Endpoints' },
  { kind: 'iot',       label: 'IoT / Smart',    icon: Lightbulb,      color: '#eab308', category: 'Endpoints' },
  { kind: 'phone',     label: 'Phone / Tablet', icon: Smartphone,     color: '#64748b', category: 'Endpoints' },
  { kind: 'printer',   label: 'Printer',        icon: Printer,        color: '#64748b', category: 'Endpoints' },
  { kind: 'ups',       label: 'UPS / Power',    icon: BatteryCharging, color: '#22c55e', category: 'Power' },
];

export const EQUIPMENT_BY_KIND: Record<string, EquipmentSpec> =
  Object.fromEntries(EQUIPMENT.map(e => [e.kind, e]));

export const EQUIPMENT_CATEGORIES = ['Internet', 'Network', 'Compute', 'Endpoints', 'Power'] as const;

// ── Cables ─────────────────────────────────────────────────────────────────

export type CableType = 'cat5e' | 'cat6' | 'cat6a' | 'fiber' | 'coax' | 'dish' | 'wifi' | 'usb' | 'power';

export const CABLES: Record<CableType, { label: string; color: string; dashed?: boolean; width: number }> = {
  cat5e: { label: 'Ethernet Cat5e',     color: '#3b82f6', width: 2.5 },
  cat6:  { label: 'Ethernet Cat6',      color: '#10b981', width: 2.5 },
  cat6a: { label: 'Ethernet Cat6a',     color: '#14b8a6', width: 3 },
  fiber: { label: 'Fiber',              color: '#f97316', width: 3 },
  coax:  { label: 'Coax',               color: '#a3a3a3', width: 3 },
  dish:  { label: 'Starlink / Dish cable', color: '#f59e0b', width: 3.5 },
  wifi:  { label: 'Wi-Fi (wireless)',   color: '#06b6d4', dashed: true, width: 2 },
  usb:   { label: 'USB',                color: '#8b5cf6', width: 2 },
  power: { label: 'Power',              color: '#ef4444', dashed: true, width: 1.5 },
};

// ── Zones (floors / rooms) ─────────────────────────────────────────────────

export const ZONE_COLORS = ['#f59e0b', '#a855f7', '#3b82f6', '#10b981', '#ec4899', '#64748b'];

// ── Node / edge data shapes ────────────────────────────────────────────────

export interface DeviceLink {
  kind: 'device' | 'agent';
  id: number;
  mac?: string; // remembered so links survive re-imports into another instance
}

export type EquipmentData = {
  kind: EquipmentKind;
  label: string;
  model?: string;
  notes?: string;
  link?: DeviceLink;
};

/** `floor` marks zones created with "Add floor" (used for stacking/numbering); rooms leave it unset. */
export type ZoneData = { label: string; color: string; floor?: boolean };
export type NoteData = { text: string };
export type CableData = { cable: CableType; label?: string };

export type EquipmentNode = Node<EquipmentData, 'equipment'>;
export type ZoneNode = Node<ZoneData, 'zone'>;
export type NoteNode = Node<NoteData, 'note'>;
export type LayoutNode = EquipmentNode | ZoneNode | NoteNode;
export type CableEdge = Edge<CableData, 'cable'>;

// ── Live data from the backend ─────────────────────────────────────────────

export interface ScannedDevice {
  id: number;
  ipAddress: string;
  hostName: string;
  macAddress: string;
  status: string;
  lastSeen?: string;
}

export interface AgentInfo {
  id: number;
  name: string;
  endpointUrl: string;
}

// ── Serialization ──────────────────────────────────────────────────────────

export const EXPORT_FORMAT = 'homelabinfo-house-layout';
export const EXPORT_VERSION = 1;

export interface LayoutDocument {
  nodes: LayoutNode[];
  edges: CableEdge[];
}

/** Strip runtime-only fields (selection, measured sizes, ...) so saved JSON stays clean. */
export function serializeLayout(nodes: Node[], edges: Edge[]): LayoutDocument {
  return {
    nodes: nodes.map(n => {
      const out: Record<string, unknown> = {
        id: n.id,
        type: n.type,
        position: { x: Math.round(n.position.x), y: Math.round(n.position.y) },
        data: n.data,
      };
      if (n.parentId) out.parentId = n.parentId;
      if (n.type === 'zone') {
        out.width = Math.round(n.width ?? n.measured?.width ?? 600);
        out.height = Math.round(n.height ?? n.measured?.height ?? 240);
      }
      return out as unknown as LayoutNode;
    }),
    edges: edges.map(e => ({
      id: e.id,
      type: 'cable',
      source: e.source,
      target: e.target,
      sourceHandle: e.sourceHandle ?? undefined,
      targetHandle: e.targetHandle ?? undefined,
      data: (e.data ?? { cable: 'cat6' }) as CableData,
    })),
  };
}

/** Parent nodes must precede their children in the array, so zones go first. */
export function sortNodes<T extends Node>(nodes: T[]): T[] {
  return [...nodes].sort((a, b) => (a.type === 'zone' ? 0 : 1) - (b.type === 'zone' ? 0 : 1));
}

/** Validate an untrusted document (from the API or an imported file). Throws on bad input. */
export function parseLayout(raw: unknown): LayoutDocument {
  if (!raw || typeof raw !== 'object') throw new Error('Not a JSON object');
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.nodes) || !Array.isArray(obj.edges)) throw new Error('Missing "nodes" or "edges" arrays');

  const ids = new Set<string>();
  const nodes: LayoutNode[] = [];
  for (const n of obj.nodes as Record<string, unknown>[]) {
    if (!n || typeof n.id !== 'string' || !['zone', 'equipment', 'note'].includes(n.type as string)) continue;
    const pos = n.position as { x?: unknown; y?: unknown } | undefined;
    if (!pos || typeof pos.x !== 'number' || typeof pos.y !== 'number') continue;
    if (!n.data || typeof n.data !== 'object') continue;
    if (n.type === 'equipment' && !EQUIPMENT_BY_KIND[(n.data as EquipmentData).kind]) {
      (n.data as EquipmentData).kind = 'router';
    }
    ids.add(n.id);
    nodes.push({
      id: n.id,
      type: n.type,
      position: { x: pos.x, y: pos.y },
      data: n.data,
      ...(typeof n.parentId === 'string' ? { parentId: n.parentId } : {}),
      ...(n.type === 'zone' ? { width: Number(n.width) || 600, height: Number(n.height) || 240 } : {}),
    } as LayoutNode);
  }
  // Drop parent references that point nowhere (or at non-zones).
  const zoneIds = new Set(nodes.filter(n => n.type === 'zone').map(n => n.id));
  for (const n of nodes) {
    if (n.parentId && (!zoneIds.has(n.parentId) || n.type === 'zone')) delete n.parentId;
  }

  const edges: CableEdge[] = [];
  for (const e of obj.edges as Record<string, unknown>[]) {
    if (!e || typeof e.id !== 'string' || typeof e.source !== 'string' || typeof e.target !== 'string') continue;
    if (!ids.has(e.source) || !ids.has(e.target)) continue;
    const data = (e.data && typeof e.data === 'object' ? e.data : {}) as CableData;
    if (!CABLES[data.cable]) data.cable = 'cat6';
    edges.push({
      id: e.id,
      type: 'cable',
      source: e.source,
      target: e.target,
      sourceHandle: typeof e.sourceHandle === 'string' ? e.sourceHandle : undefined,
      targetHandle: typeof e.targetHandle === 'string' ? e.targetHandle : undefined,
      data,
    });
  }
  return { nodes: sortNodes(nodes), edges };
}

export const newId = (prefix: string) =>
  `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

export const FLOOR_WIDTH = 1000;
export const FLOOR_HEIGHT = 260;
const FLOOR_GAP = 40;

/**
 * One new floor, stacked on top of the existing floors the way a house is built:
 * the first is "Ground Floor", then "Floor 1", "Floor 2"... Rename it to anything
 * (Basement, Attic, Roof) afterwards. `fallback` places the first floor when none exist.
 */
export function nextFloor(nodes: { type?: string; position: { x: number; y: number }; data: unknown }[], fallback: { x: number; y: number }): ZoneNode {
  const zones = nodes.filter(n => n.type === 'zone');
  const flagged = zones.filter(n => (n.data as ZoneData).floor);
  // Layouts drawn before floors were flagged: treat every area as a floor.
  const floors = flagged.length ? flagged : zones;
  const top = floors.reduce<(typeof floors)[number] | null>((t, n) => (!t || n.position.y < t.position.y ? n : t), null);
  return {
    id: newId('zone'),
    type: 'zone',
    position: top ? { x: top.position.x, y: top.position.y - FLOOR_HEIGHT - FLOOR_GAP } : fallback,
    width: FLOOR_WIDTH,
    height: FLOOR_HEIGHT,
    data: {
      label: floors.length === 0 ? 'Ground Floor' : `Floor ${floors.length}`,
      color: ZONE_COLORS[floors.length % ZONE_COLORS.length],
      floor: true,
    },
  };
}
