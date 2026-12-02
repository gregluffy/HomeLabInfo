import HouseLayoutEditor from "@/components/house/HouseLayoutEditor";
import Link from "next/link";
import { Home } from "lucide-react";
import { btnIcon } from "@/lib/ui";

export default function HouseLayoutPage() {
  return (
    <div className="h-full bg-neutral-950 text-white font-sans flex flex-col overflow-hidden">
      <header className="px-6 py-4 border-b border-white/10 bg-black/50 backdrop-blur-md relative z-10 w-full shrink-0">
        <div className="flex items-center gap-4">
          <Link href="/" className={btnIcon} title="Back to Dashboard">
            <Home className="w-4 h-4" />
          </Link>
          <div>
            <h1 className="text-xl font-black tracking-tight text-white">House Layout</h1>
            <p className="text-neutral-400 text-xs">
              Draw the physical network: floors, cable runs and hardware, linked to your real devices.
            </p>
          </div>
        </div>
      </header>

      <main className="flex-1 min-h-0 w-full">
        <HouseLayoutEditor />
      </main>
    </div>
  );
}
