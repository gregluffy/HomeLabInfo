"use client";

import { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, RefreshCw, Search, Box, Server, Router as RouterIcon, Loader2, AlertTriangle } from 'lucide-react';
import { apiFetch } from '@/lib/apiFetch';
import type { DeviceLink } from '@/lib/houseLayout';
import type { AgentStats } from '@/lib/types';
import { btn } from '@/lib/ui';
import { LiveDataContext, agentHost, useLinkedInfo } from './LayoutNodes';

function Bar({ label, used, total, unit, pct: pctOverride }: { label: string; used?: number; total?: number; unit?: string; pct?: number }) {
  const pct = pctOverride ?? (total ? Math.min(100, Math.round(((used ?? 0) / total) * 100)) : 0);
  const color = pct > 85 ? 'bg-rose-500' : pct > 65 ? 'bg-amber-400' : 'bg-indigo-500';
  return (
    <div>
      <div className="flex justify-between text-[11px] font-mono mb-1">
        <span className="text-neutral-500">{label}</span>
        <span className="text-neutral-300">
          {total != null ? `${(used ?? 0).toFixed(1)} / ${total.toFixed(1)} ${unit} ` : ''}<span className="text-neutral-500">({pct}%)</span>
        </span>
      </div>
      <div className="h-1.5 bg-neutral-800 rounded-full overflow-hidden">
        <div className={`h-full rounded-full ${color}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-1.5 border-b border-white/5 last:border-0 text-sm">
      <span className="text-neutral-500">{k}</span>
      <span className="text-neutral-200 font-mono text-right break-all">{v}</span>
    </div>
  );
}

function AgentDetails({ agentId }: { agentId: number }) {
  const live = useContext(LiveDataContext);
  const agent = live.agents.get(agentId);
  const cached = live.agentStatus.get(agentId);
  const [stats, setStats] = useState<AgentStats | null>(cached?.stats ?? null);
  const [error, setError] = useState(cached ? !cached.ok : false);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');

  const load = useCallback(() => {
    apiFetch(`/agents/${agentId}/stats`)
      .then(res => { if (!res.ok) throw new Error(); return res.json(); })
      .then((data: AgentStats) => { setStats(data); setError(false); })
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  }, [agentId]);
  const refresh = () => { setLoading(true); load(); };

  // Always fetch fresh numbers on open; the cached probe fills the view meanwhile.
  useEffect(load, [load]);

  const containers = useMemo(() => {
    const list = [...(stats?.containers ?? [])].sort((a, b) =>
      (a.state === 'running' ? 0 : 1) - (b.state === 'running' ? 0 : 1) || a.name.localeCompare(b.name));
    const q = query.trim().toLowerCase();
    return q ? list.filter(c => `${c.name} ${c.image} ${c.state}`.toLowerCase().includes(q)) : list;
  }, [stats, query]);

  if (!agent) return <p className="text-sm text-amber-400">This agent no longer exists.</p>;
  const running = stats?.containers?.filter(c => c.state === 'running').length ?? 0;
  const host = stats?.host;

  return (
    <>
      <div className="flex items-center justify-between gap-3 mb-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-white font-bold"><Server className="w-4 h-4 text-indigo-400 shrink-0" /><span className="truncate">{agent.name}</span></div>
          <div className="text-[11px] font-mono text-neutral-500 truncate">{agent.endpointUrl}</div>
        </div>
        <button onClick={refresh} disabled={loading} className={btn}>
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      {error && (
        <div className="mb-4 p-3 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" /> The agent is not answering{stats ? '; showing the last known data.' : '.'}
        </div>
      )}

      {host && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-5 mb-5 p-3 rounded-xl bg-black/30 border border-white/5">
          <Bar label="CPU" pct={Math.round(host.cpuPercentage)} />
          <Bar label="RAM" used={host.memoryUsedMB / 1024} total={host.memoryTotalMB / 1024} unit="GB" />
          <Bar label="DISK" used={host.diskUsedGB} total={host.diskTotalGB} unit="GB" />
        </div>
      )}

      {!stats && !loading && (
        <p className="text-xs text-neutral-500">No data yet. Check that the agent is running and its endpoint ({agent.endpointUrl}) is reachable from the HomeLabInfo server, then press Refresh.</p>
      )}

      {(stats || loading) && <div className="flex items-center justify-between mb-2">
        <h4 className="text-xs font-bold uppercase tracking-widest text-neutral-400 flex items-center gap-1.5">
          <Box className="w-3.5 h-3.5" /> Docker containers
        </h4>
        {stats && <span className="text-[11px] font-mono text-neutral-500">{running} running / {stats.containers?.length ?? 0}</span>}
      </div>}

      {!stats && loading && (
        <div className="py-8 flex items-center justify-center text-neutral-500 text-sm"><Loader2 className="w-4 h-4 animate-spin mr-2" /> Asking the agent…</div>
      )}

      {stats && (stats.containers?.length ?? 0) > 6 && (
        <div className="flex items-center gap-2 px-3 mb-2 rounded-lg bg-black/40 border border-white/10">
          <Search className="w-3.5 h-3.5 text-neutral-500" />
          <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Filter by name, image or state"
            className="w-full bg-transparent py-2 text-sm text-white placeholder-neutral-500 outline-none" />
        </div>
      )}

      {stats && (
        <div className="grid grid-cols-1 gap-1.5">
          {containers.length === 0 && <p className="text-sm text-neutral-500 py-4 text-center">{query ? 'No containers match.' : 'This agent reports no containers.'}</p>}
          {containers.map(c => {
            const up = c.state === 'running';
            return (
              <div key={c.id} className="flex items-center gap-3 px-3 py-2 rounded-lg bg-white/[0.03] border border-white/5">
                <span className={`w-2 h-2 rounded-full shrink-0 ${up ? 'bg-emerald-400 shadow-[0_0_6px_#34d399]' : 'bg-neutral-600'}`} title={c.state} />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold text-white truncate" title={c.name}>{c.name.replace(/^\//, '')}</div>
                  <div className="text-[11px] font-mono text-neutral-500 truncate" title={c.image}>{c.image}</div>
                </div>
                <span className={`text-[11px] font-mono shrink-0 max-w-[45%] truncate ${up ? 'text-emerald-300/80' : 'text-neutral-500'}`} title={c.status}>{c.status || c.state}</span>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}

function DeviceDetails({ deviceId }: { deviceId: number }) {
  const live = useContext(LiveDataContext);
  const d = live.devices.get(deviceId);
  if (!d) return <p className="text-sm text-amber-400">This device was removed from the inventory.</p>;
  const online = d.status === 'Online';
  // A VM agent running on this device: offer its containers here too.
  const agent = [...live.agents.values()].find(a => agentHost(a) === d.ipAddress);
  return (
    <>
      <div className="flex items-center gap-2 text-white font-bold mb-3"><RouterIcon className="w-4 h-4 text-emerald-400" />{d.hostName || 'Unknown'}</div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 p-3 rounded-xl bg-black/30 border border-white/5">
        <Row k="Status" v={<span className={online ? 'text-emerald-400' : 'text-rose-400'}>{d.status}</span>} />
        <Row k="IP address" v={d.ipAddress || '—'} />
        <Row k="MAC address" v={d.macAddress || '—'} />
        {d.lastSeen && <Row k="Last seen" v={new Date(d.lastSeen.endsWith('Z') ? d.lastSeen : `${d.lastSeen}Z`).toLocaleString()} />}
      </div>
      {agent && (
        <div className="mt-5">
          <AgentDetails agentId={agent.id} />
        </div>
      )}
    </>
  );
}

export default function DetailsModal({ link, title, onClose }: { link: DeviceLink; title: string; onClose: () => void }) {
  const linked = useLinkedInfo(link);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  if (typeof document === 'undefined') return null;
  const online = linked && !('missing' in linked) ? linked.online : undefined;

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="bg-neutral-900 border border-white/10 rounded-2xl w-full max-w-4xl shadow-2xl flex flex-col max-h-[90vh]">
        <div className="flex justify-between items-center px-5 py-4 border-b border-white/10">
          <h3 className="font-bold text-white flex items-center gap-2 min-w-0">
            <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${online === true ? 'bg-emerald-400 shadow-[0_0_6px_#34d399]' : online === false ? 'bg-rose-500' : 'bg-neutral-500'}`} />
            <span className="truncate">{title}</span>
          </h3>
          <button onClick={onClose} className="text-neutral-400 hover:text-white" title="Close"><X className="w-4 h-4" /></button>
        </div>
        <div className="px-5 py-4 overflow-y-auto">
          {link.kind === 'agent' ? <AgentDetails agentId={link.id} /> : <DeviceDetails deviceId={link.id} />}
        </div>
      </div>
    </div>,
    document.body,
  );
}
