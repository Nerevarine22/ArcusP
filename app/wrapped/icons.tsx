import { symbol } from "./cards";
import type { WrappedProject } from "@/lib/farm-wrapped";
import styles from "./wrapped.module.css";

const paths = {
  wallet: "M18 8V5a2 2 0 0 0-2.5-2L5 5a2.5 2.5 0 0 0-2 2.5V18a3 3 0 0 0 3 3h13a2 2 0 0 0 2-2V10a2 2 0 0 0-2-2H6a2 2 0 0 1-2-2M21 12h-4a2.5 2.5 0 0 0 0 5h4",
  trade: "M3 7h17m-4-4 4 4-4 4M21 17H4m4-4-4 4 4 4",
  info: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 11v5M12 7.5v.1",
  points: "M10 3C11 10 12 11 19 12C12 13 11 14 10 21C9 14 8 13 1 12C8 11 9 10 10 3ZM19 2v6m-3-3h6M20 17v4m-2-2h4",
  grid: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  help: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM9 9a3 3 0 1 1 4.5 2.6c-1 .6-1.5 1-1.5 2.4M12 17h.01",
  close: "m6 6 12 12M6 18 18 6",
  paste: "M9 5H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3M9 3h6v4H9zM9 12h6m-6 4h4",
  check: "m5 12 4.5 4.5L19 7",
  arrow: "M4 12h16m-7-7 7 7-7 7",
  back: "M20 12H4m7 7-7-7 7-7",
  previous: "m15 5-7 7 7 7",
  next: "m9 5 7 7-7 7",
  expand: "M4 10V4h6m4 0h6v6M4 14v6h6m4 0h6v-6",
  lock: "M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3m-4 5v2",
  download: "M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5",
  copy: "M9 9h12v12H9zM15 6V3H3v12h3",
  stack: "m2 7 10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5",
};
export function Icon({ name, size = 18 }: { name: keyof typeof paths; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth={name === "check" ? 3 : 1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={paths[name]} />
  </svg>;
}

export function ProjectIcon({ id }: { id: WrappedProject }) {
  return <span aria-hidden="true" className={styles.symbol} data-project={id}>
    <img src={symbol(id)} alt="" />
  </span>;
}
