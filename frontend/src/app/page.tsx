"use client";
import NetworkSummaryCard from "../components/NetworkSummaryCard";
import AppsSummaryCard from "../components/AppsSummaryCard";
import Link from 'next/link';
import { Network, Settings, House } from 'lucide-react';
import { useState } from 'react';
import SettingsModal from "../components/SettingsModal";
import Logo from "@/components/Logo";

export default function Dashboard() {
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  return (
    <div className="h-full overflow-y-auto bg-neutral-950 text-white font-sans selection:bg-purple-500/30">
      
      {/* Background Decor */}
      <div className="fixed inset-0 z-0 flex justify-center pointer-events-none opacity-20">
        <div className="w-[1000px] h-[1000px] bg-purple-600 rounded-full blur-[150px] -top-64 -left-32 absolute"></div>
        <div className="w-[800px] h-[800px] bg-blue-600 rounded-full blur-[150px] top-32 right-[-20%] absolute"></div>
      </div>
      
      <main className="relative z-10 max-w-7xl mx-auto px-6 py-12">
        <header className="mb-12 flex justify-between items-center flex-wrap gap-8">
          <div className="flex items-center gap-4 sm:gap-6">
            <Logo className="w-12 h-12 sm:w-16 sm:h-16" />
            <div>
              <h1 className="text-3xl sm:text-5xl font-black tracking-tight bg-gradient-to-br from-white via-neutral-200 to-neutral-500 bg-clip-text text-transparent mb-1 sm:mb-2">
                Homelabinfo
              </h1>
              <p className="text-neutral-500 text-xs sm:text-sm tracking-wide max-w-xl">
                Network &amp; container overview
              </p>
            </div>
          </div>
          <div className="flex items-center gap-4 flex-wrap">
            <Link href="/topology" className="bg-neutral-800 hover:bg-neutral-700 border border-white/10 px-5 py-3 rounded-xl text-white font-semibold transition-all flex items-center gap-2 w-44 justify-center whitespace-nowrap">
              <Network className="w-5 h-5 text-neutral-400" /> Topology
            </Link>
            <Link href="/house" className="bg-neutral-800 hover:bg-neutral-700 border border-white/10 px-5 py-3 rounded-xl text-white font-semibold transition-all flex items-center gap-2 w-44 justify-center whitespace-nowrap">
              <House className="w-5 h-5 text-neutral-400" /> House Layout
            </Link>
            <button
              onClick={() => setIsSettingsOpen(true)}
              className="bg-neutral-800 hover:bg-neutral-700 border border-white/10 px-5 py-3 rounded-xl text-white font-semibold transition-all flex items-center gap-2 w-44 justify-center whitespace-nowrap"
            >
              <Settings className="w-5 h-5 text-neutral-400" /> Settings
            </button>
          </div>
        </header>

        {/* Settings Modal */}
        <SettingsModal 
          isOpen={isSettingsOpen} 
          onClose={() => setIsSettingsOpen(false)} 
        />

        {/* Dashboard Grid */}
        <div className="flex flex-col gap-8">
           <NetworkSummaryCard />
           <AppsSummaryCard />
        </div>
      </main>
    </div>
  );
}
