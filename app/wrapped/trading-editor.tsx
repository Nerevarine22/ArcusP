import { useEffect, useRef, useState } from "react";
import { parseTradingInput, projectNames, type ManualProject, type ManualTrading, type TokenVolume } from "@/lib/farm-wrapped";
import { Icon, ProjectIcon } from "./icons";
import styles from "./wrapped.module.css";

const emptyRow = { token: "", volume: "" };

export function TradingEditor({ projects, trading, apply, close }: {
  projects: ManualProject[]; trading: ManualTrading; apply: (values: ManualTrading) => void; close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current?.showModal(); }, []);
  const [draft, setDraft] = useState(trading);
  const next = { ...trading };
  const fields = projects.map(id => {
    const { feesPaid = "", tokens = [] } = draft[id] ?? {};
    const rows = tokens.length ? tokens : [emptyRow];
    const { value, error } = parseTradingInput(feesPaid, rows);
    if (value) next[id] = value;
    else delete next[id];
    function update(edited: TokenVolume[], fees = feesPaid) {
      setDraft({ ...draft, [id]: { feesPaid: fees, tokens: edited } });
    }
    const name = id === "variational" ? "Variational Omni" : projectNames[id];
    return { error, field: <fieldset key={id} className={styles.marketFields}>
      <legend><ProjectIcon id={id} />{name}</legend>
      <label htmlFor={id + "-fees"}>Fees paid (USD)</label>
      <input id={id + "-fees"} aria-label={name + " fees paid (USD)"} inputMode="decimal" placeholder="Optional"
        autoComplete="off" value={feesPaid} onChange={e => update(rows, e.target.value)} />
      <div className={styles.tokenRow}><span>Token</span><span>Volume (USD)</span></div>
      {rows.map((row, index) => {
        const change = (newRow: TokenVolume) => update(rows.map((item, i) => i === index ? newRow : item));
        const suffix = " " + (index + 1);
        return <div key={index} className={styles.tokenRow}>
          <input aria-label={name + " token" + suffix} value={row.token} placeholder="BTC" spellCheck={false} autoComplete="off"
            onChange={e => change({ ...row, token: e.target.value })} />
          <input aria-label={name + " volume (USD)" + suffix} value={row.volume} inputMode="decimal" placeholder="Optional"
            autoComplete="off" onChange={e => change({ ...row, volume: e.target.value })} />
          <button type="button" aria-label={"Remove " + name + " token" + suffix}
            onClick={() => update(rows.filter((_, i) => i !== index))}><Icon name="close" size={17} /></button>
        </div>;
      })}
      <button className={styles.addRow} type="button" onClick={() => update([...rows, emptyRow])}>+ Add token</button>
      {error && <div className={styles.feedback} role="alert">{error}</div>}
    </fieldset> };
  });
  const invalid = fields.some(entry => !!entry.error);
  return <dialog ref={dialog} className={styles.pointEditor} aria-labelledby="trading-title" onClose={close} data-lenis-prevent="">
    <form onSubmit={event => {
      event.preventDefault();
      if (invalid) return;
      dialog.current?.close();
      apply(next);
    }}>
      <button type="button" className={styles.close} aria-label="Close" onClick={() => dialog.current?.close()}><Icon name="close" /></button>
      <h2 id="trading-title">Manual trading data</h2>
      <p>Enter 2026 fees and volume by token across all wallets. The highest volume determines your favorite. For a single total, leave the token blank.</p>
      {fields.map(entry => entry.field)}
      <div className={styles.pointActions}>
        <button type="button" onClick={() => setDraft({})}>Clear all</button>
        <button type="submit" disabled={invalid} className={styles.primary}>Apply data</button>
      </div>
    </form>
  </dialog>;
}
