import Image from "next/image";

/** App logo. `unoptimized` serves the SVG as-is instead of routing it through the image optimizer. */
export default function Logo({ className = "" }: { className?: string }) {
  return (
    <Image
      src="/logo.svg"
      alt="HomeLab Logo"
      width={64}
      height={64}
      unoptimized
      priority
      className={`drop-shadow-[0_0_15px_rgba(96,165,250,0.6)] ${className}`}
    />
  );
}
