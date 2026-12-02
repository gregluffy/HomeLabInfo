"use client";

import { Layers, Square, StickyNote, PanelLeftClose } from 'lucide-react';
import {
  CABLES, EQUIPMENT, EQUIPMENT_CATEGORIES,
  type CableType, type EquipmentKind,
} from '@/lib/houseLayout';

export type PaletteItem =
  | { type: 'equipment'; kind: EquipmentKind }
  | { type: 'zone' }
  | { type: 'note' };

export const PALETTE_MIME = 'application/x-homelab-layout-item';

interface Props {
  onAdd: (item: PaletteItem) => void;
  onAddFloorStack: () => void;
  cable: CableType;
  onCableChange: (c: CableType) => void;
  onClose: () => void;
}

function DraggableItem({ item, onAdd, children, title }: { item: PaletteItem; onAdd: (i: PaletteItem) => void; children: React.ReactNode; title: string }) {
  return (
    <button
      type="button"
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData(PALETTE_MIME, JSON.stringify(item));
        e.dataTransfer.effectAllowed = 'move';
      }}
      onClick={() => onAdd(item)}
      title={`${title} — drag onto the canvas, or click to add`}
      className="flex items-center gap-2 w-full px-2.5 py-2 rounded-lg bg-white/[0.03] hover:bg-white/[0.08] border border-white/5 hover:border-white/15 text-left text-xs text-neutral-200 cursor-grab active:cursor-grabbing transition-colors"
    >
      {children}
    </button>
  );
}

export default function Palette({ onAdd, onAddFloorStack, cable, onCableChange, onClose }: Props) {
  return (
    <aside className="w-64 shrink-0 h-full overflow-y-auto border-r border-white/10 bg-neutral-950/95 backdrop-blur p-4 flex flex-col gap-5">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-black uppercase tracking-wider text-neutral-300">Components</h2>
        <button onClick={onClose} className="text-neutral-500 hover:text-white" title="Hide drawer">
          <PanelLeftClose className="w-4 h-4" />
        </button>
      </div>

      <section>
        <h3 className="text-[10px] font-bold uppercase tracking-widest text-neutral-500 mb-2">Areas</h3>
        <div className="flex flex-col gap-1.5">
          <button
            type="button"
            onClick={onAddFloorStack}
            className="flex items-center gap-2 w-full px-2.5 py-2 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 text-left text-xs font-semibold text-amber-200 transition-colors"
            title="Adds Roof, Attic, Floor 2 and Floor 1 stacked like the house"
          >
            <Layers className="w-4 h-4" /> Add floor stack
          </button>
          <DraggableItem item={{ type: 'zone' }} onAdd={onAdd} title="Floor / room">
            <Square className="w-4 h-4 text-neutral-400" /> Floor / Room
          </DraggableItem>
          <DraggableItem item={{ type: 'note' }} onAdd={onAdd} title="Note">
            <StickyNote className="w-4 h-4 text-yellow-300" /> Note
          </DraggableItem>
        </div>
      </section>

      {EQUIPMENT_CATEGORIES.map(cat => (
        <section key={cat}>
          <h3 className="text-[10px] font-bold uppercase tracking-widest text-neutral-500 mb-2">{cat}</h3>
          <div className="flex flex-col gap-1.5">
            {EQUIPMENT.filter(e => e.category === cat).map(e => {
              const Icon = e.icon;
              return (
                <DraggableItem key={e.kind} item={{ type: 'equipment', kind: e.kind }} onAdd={onAdd} title={e.label}>
                  <Icon className="w-4 h-4 shrink-0" style={{ color: e.color }} /> {e.label}
                </DraggableItem>
              );
            })}
          </div>
        </section>
      ))}

      <section>
        <h3 className="text-[10px] font-bold uppercase tracking-widest text-neutral-500 mb-2">New cable type</h3>
        <p className="text-[10px] text-neutral-500 mb-2">Drag between the dots on a component&apos;s edges to connect it.</p>
        <div className="flex flex-col gap-1">
          {(Object.keys(CABLES) as CableType[]).map(c => (
            <label key={c} className={`flex items-center gap-2 px-2 py-1.5 rounded-md text-xs cursor-pointer ${cable === c ? 'bg-white/10 text-white' : 'text-neutral-400 hover:bg-white/5'}`}>
              <input type="radio" name="cable" className="hidden" checked={cable === c} onChange={() => onCableChange(c)} />
              <svg width="28" height="6" className="shrink-0">
                <line x1="0" y1="3" x2="28" y2="3" stroke={CABLES[c].color} strokeWidth={CABLES[c].width} strokeDasharray={CABLES[c].dashed ? '5 4' : undefined} />
              </svg>
              {CABLES[c].label}
            </label>
          ))}
        </div>
      </section>
    </aside>
  );
}
