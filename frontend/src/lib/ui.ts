// Shared button styles, so every page uses the same compact buttons.
// Pair them with 14px icons (`w-3.5 h-3.5`).

const base =
  "inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap " +
  "transition-colors disabled:opacity-50 disabled:cursor-not-allowed";

/** Default (secondary) action. */
export const btn = `${base} border border-white/10 bg-white/5 hover:bg-white/10 text-neutral-200 hover:text-white`;

/** The one main action of a view or dialog. */
export const btnPrimary = `${base} bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg shadow-indigo-500/20`;

/** Destructive action. */
export const btnDanger = `${base} border border-rose-500/20 text-rose-400 hover:bg-rose-500/10 hover:text-rose-300`;

/** Square icon-only button (navigation, copy, close-like actions). */
export const btnIcon =
  "inline-flex items-center justify-center p-2 rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 " +
  "text-neutral-300 hover:text-white transition-colors disabled:opacity-50 disabled:cursor-not-allowed";
