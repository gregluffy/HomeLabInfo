"use client";

import { useEffect, useState } from "react";
import Link from 'next/link';
import { Loader2, AlertTriangle, Network } from 'lucide-react';
import { apiFetch } from "@/lib/apiFetch";

interface NetworkDevice {
  id: number;
  ipAddress: string;
  hostName: string;
  status: string;
}

async function loadDevices(): Promise<NetworkDevice[] | null> {
  try {
    const res = await apiFetch("/scanner/devices");
    if (!res.ok) return null;
    const data = await res.json();
    return Array.isArray(data) ? data : null;
  } catch (err) {
    console.error("Failed to fetch devices", err);
    return null;
  }
}

export default function NetworkSummaryCard() {
  const [devices, setDevices] = useState<NetworkDevice[]>([]);
  const [isScanning, setIsScanning] = useState(false);
  const [baseIp, setBaseIp] = useState("192.168.2.");
  const [deepScan, setDeepScan] = useState(true);
  const [isPolling, setIsPolling] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);

  const fetchDevices = () => loadDevices().then(d => { if (d) setDevices(d); });

  useEffect(() => {
    loadDevices().then(d => { if (d) setDevices(d); });

    (async () => {
      try {
        const res = await apiFetch("/settings/BaseIpPrefix");
        if (res.ok) {
          const data = await res.json();
          if (data.value) setBaseIp(data.value);
        }
      } catch { }

      try {
        const res = await apiFetch("/settings/LivePollingEnabled");
        if (res.ok) {
          const data = await res.json();
          if (data.value) setIsPolling(data.value === 'true');
        }
      } catch { }

      try {
        const res = await apiFetch("/settings/DeepScanEnabled");
        if (res.ok) {
          const data = await res.json();
          if (data.value) setDeepScan(data.value === 'true');
        }
      } catch { }
    })();
  }, []);

  const handlePollingToggle = (enabled: boolean) => {
    setIsPolling(enabled);
    apiFetch("/settings/LivePollingEnabled", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ value: enabled.toString() })
    }).catch(() => {});
  };

  const handleDeepScanToggle = (enabled: boolean) => {
    setDeepScan(enabled);
    apiFetch("/settings/DeepScanEnabled", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ value: enabled.toString() })
    }).catch(() => {});
  };

  const handleScan = async () => {
    if (isScanning) return;
    setIsScanning(true);
    setScanError(null);
    try {
      await apiFetch("/settings/BaseIpPrefix", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ value: baseIp })
      }).catch(() => {});

      const res = await apiFetch(`/scanner/scan?baseIp=${encodeURIComponent(baseIp)}&doPortScan=${deepScan}`, { method: "POST" });
      if (!res.ok) throw new Error("API request failed");
      const data = await res.json();
      setDevices(data);
    } catch (err) {
      console.error("Failed to scan", err);
      setScanError("Failed to connect to the scanner API. Please verify that the backend service is running.");
    } finally {
      setIsScanning(false);
    }
  };

  // Auto-poll DB every 10 seconds for real-time updates
  useEffect(() => {
    if (!isPolling) return;
    const interval = setInterval(() => {
      if (!isScanning) fetchDevices();
    }, 10000);
    return () => clearInterval(interval);
  }, [isScanning, isPolling]);

  const onlineCount = devices.filter(d => d.status === "Online").length;
  const offlineCount = devices.filter(d => d.status === "Offline").length;

  return (
    <div className="bg-white/5 backdrop-blur-lg border border-white/10 p-6 rounded-3xl flex flex-col h-[500px]">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 gap-4">
        <div className="flex items-center gap-4">
          <Link href="/network" className="group flex items-center gap-2">
              <Network className="w-6 h-6 text-purple-400" />
              <h2 className="text-2xl font-bold text-white group-hover:text-purple-400 transition-colors">Network</h2>
              <svg className="w-5 h-5 text-neutral-500 group-hover:text-purple-400 group-hover:translate-x-1 transition-all" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7" /></svg>
          </Link>
          
          {(onlineCount > 0 || offlineCount > 0) && (
            <div className="flex gap-2 text-xs font-semibold">
                <span className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 shadow-[0_0_10px_rgba(52,211,153,0.1)]">
                    <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></div>
                    {onlineCount} <span className="hidden xs:inline">Online</span>
                </span>
                {offlineCount > 0 && (
                  <span className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-rose-500/10 text-rose-400 border border-rose-500/20">
                      {offlineCount} <span className="hidden xs:inline">Offline</span>
                  </span>
                )}
            </div>
          )}
        </div>
        
        <div className="flex gap-2 p-1 bg-black/40 rounded-xl items-center border border-white/5 w-full sm:w-auto">
            <input 
              type="text" 
              value={baseIp} 
              onChange={(e) => setBaseIp(e.target.value)}
              className="bg-transparent px-3 py-1 text-white placeholder-neutral-500 focus:outline-none focus:ring-1 focus:ring-purple-500/50 flex-1 sm:w-48 font-mono text-xs rounded-lg"
              placeholder="192.168.1., 192.168.2."
            />

            {/* Deep Scan Toggle */}
            <div className="relative group flex items-center gap-1.5 px-1">
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={deepScan}
                  onChange={(e) => handleDeepScanToggle(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-7 h-4 bg-neutral-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-neutral-300 after:border after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-purple-600"></div>
              </label>
              <label className="text-[10px] font-semibold text-neutral-400 whitespace-nowrap select-none cursor-pointer hidden sm:inline" onClick={() => handleDeepScanToggle(!deepScan)}>Deep Scan</label>

              {/* Tooltip */}
              <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-48 p-2 bg-neutral-900 text-neutral-300 text-[10px] leading-snug rounded-lg shadow-xl opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity z-10 border border-white/10 text-center">
                Perform a thorough port scan to discover more device details. This will take significantly longer.
                <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-white/10"></div>
              </div>
            </div>

            {/* Auto Poll Toggle */}
            <div className="relative group flex items-center gap-1.5 px-1">
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPolling}
                  onChange={(e) => handlePollingToggle(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-7 h-4 bg-neutral-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-neutral-300 after:border after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-purple-600"></div>
              </label>
              <label className="text-[10px] font-semibold text-neutral-400 whitespace-nowrap select-none cursor-pointer hidden sm:inline" onClick={() => handlePollingToggle(!isPolling)}>Live Polling</label>
              
              {/* Tooltip */}
              <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-48 p-2 bg-neutral-900 text-neutral-300 text-[10px] leading-snug rounded-lg shadow-xl opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity z-10 border border-white/10 text-center">
                Enable auto-polling to see new devices in real-time if you trigger network scans from external applications (like n8n).
                <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-white/10"></div>
              </div>
            </div>

            <button 
              onClick={handleScan}
              disabled={isScanning}
              className="bg-white/10 hover:bg-white/20 text-white text-xs font-semibold px-4 py-1.5 rounded-lg transition-all disabled:opacity-50 min-w-[80px] flex items-center justify-center gap-2"
            >
              {isScanning ? (
                <>
                  <Loader2 className="w-3 h-3 animate-spin" />
                  <span className="hidden xs:inline">Scanning</span>
                </>
              ) : (
                "Scan"
              )}
            </button>
        </div>
      </div>

      {scanError && (
        <div className="mb-4 p-3 bg-red-500/10 border border-red-500/20 text-red-400 text-xs rounded-lg flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 flex-shrink-0" />
          {scanError}
        </div>
      )}

      <div className="flex-1 overflow-y-auto pr-2 custom-scrollbar">
        {devices.length === 0 && !isScanning ? (
           <div className="text-neutral-500 text-sm text-center mt-10">No devices found.</div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
            {devices.map((device) => (
              <Link href="/network" key={device.id} className="flex items-center justify-between p-3 rounded-xl bg-white/5 hover:bg-white/10 border border-transparent hover:border-white/10 transition-colors cursor-pointer group">
                <div className="overflow-hidden pr-2">
                  <p className="text-sm font-bold text-white truncate group-hover:text-purple-300 transition-colors">{device.hostName}</p>
                  <p className="text-xs text-neutral-400 font-mono mt-0.5">{device.ipAddress}</p>
                </div>
                <div className="flex-shrink-0">
                  <div className={`w-2.5 h-2.5 rounded-full ${device.status === 'Online' ? 'bg-emerald-400 animate-pulse' : 'bg-rose-500'} shadow-[0_0_8px_rgba(0,0,0,0.5)]`} title={device.status}></div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
