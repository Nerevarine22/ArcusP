import type { Metadata } from "next";
import FarmWrapped from "./farm-wrapped";

export const metadata: Metadata = {
  title: "Farm Wrapped 2026 · Perp tools",
  description: "Create a summary card and individual project cards from your 2026 wallet activity.",
  robots: { index: false },
};

export default function WrappedPage() {
  return <FarmWrapped />;
}
