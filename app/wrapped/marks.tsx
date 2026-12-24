import { year } from "./poster-art";

// Use the same dot pattern as the year printed on the PNG.
const digits = year.flatMap((digit, i) => digit.flatMap((bits, row) =>
  Array.from({ length: 5 }, (_, col) => bits & (16 >> col)
    ? `M${(6 * i + col) * 10} ${row * 10}h8v8h-8Z` : "")
)).join("");

export function YearMark() {
  return <>
    <span className="sr-only">2026</span>
    <svg aria-hidden="true" viewBox="0 0 228 68" fill="currentColor"><path d={digits} /></svg>
  </>;
}

export function Snowflake() {
  return <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" aria-hidden="true">
    {[0, 60, 120, 180, 240, 300].map(angle =>
      <path key={angle} transform={`rotate(${angle} 16 16)`} d="M16 16V2m-4 4 4 4 4-4" />)}
  </svg>;
}
