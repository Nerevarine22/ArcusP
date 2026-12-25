import { useEffect, useRef, useState } from "react";
import { entryNames, parseTradingInput, type ManualProject, type ManualTrading, type TokenVolume } from "@/lib/farm-wrapped";
import { Icon, ProjectIcon } from "./icons";
import styles from "./wrapped.module.css";

const emptyRow = { token: "", volume: "" };

export function TradingEditor({ id, trading, apply, close }: {
  id: ManualProject; trading: ManualTrading;
  apply: (trading: ManualTrading) => void; close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current?.showModal(); }, []);
  const name = entryNames[id];
  const entry = trading[id];
  const [rows, setRows] = useState<TokenVolume[]>(entry?.tokens.length ? entry.tokens : [emptyRow]);
  const [fees, setFees] = useState(entry?.feesPaid ?? "");
  const { value, error } = parseTradingInput(fees, rows);
  const removing = !!entry && !value && !error;
  const disabled = !!error || (!value && !entry);

  function change(index: number, row: TokenVolume) {
    setRows(rows.map((item, i) => i === index ? row : item));
  }

  return <dialog ref={dialog} className={styles.tradingEditor} aria-labelledby="trading-title" onClose={close} data-lenis-prevent="">
    <form onSubmit={event => {
      event.preventDefault();
      if (disabled) return;
      const nextTrading = { ...trading };
      if (value) nextTrading[id] = value;
      else delete nextTrading[id];
      dialog.current?.close();
      apply(nextTrading);
    }}>
      <button type="button" className={styles.close} aria-label="Close" onClick={() => dialog.current?.close()}><Icon name="close" /></button>
      <h2 id="trading-title" className={styles.tradingTitle}>
        <ProjectIcon id={id} />{id === "variational" ? "Omni by Variational" : name}
      </h2>
      <p>Enter your 2026 totals across all wallets. Leave unknown fields blank.</p>
      <div className={styles.marketFields}>
        <div className={styles.tokenRow}>
          <span>Volume (USD)</span><span>Token</span>
        </div>
        {rows.map((row, index) => {
          const suffix = " " + (index + 1);
          return <div key={index} className={styles.tokenRow}>
            <input aria-label={name + " volume (USD)" + suffix} value={row.volume} inputMode="decimal" placeholder="Optional"
              autoComplete="off" onChange={e => change(index, { ...row, volume: e.target.value })} />
            <input aria-label={name + " token" + suffix} value={row.token} placeholder={id === "ondo" ? "e.g. NVDA" : "e.g. BTC"} spellCheck={false} autoComplete="off"
              onChange={e => change(index, { ...row, token: e.target.value })} />
            {rows.length > 1 && <button type="button" aria-label={"Remove " + name + " token" + suffix}
              onClick={() => setRows(rows.filter((_, i) => i !== index))}><Icon name="close" size={17} /></button>}
          </div>;
        })}
        <button className={styles.addRow} type="button" onClick={() => setRows([...rows, emptyRow])}>
          <Icon name="plus" size={15} /> Add token
        </button>
        <p>Enter a total without a token, or split volume by token. Rows are added together. The token with the highest volume appears under Most traded.</p>
        <label className={styles.feesField}>Fees paid (USD)
          <input inputMode="decimal" placeholder="Optional" autoComplete="off" value={fees} onChange={e => setFees(e.target.value)} />
        </label>
        {error && <div className={styles.feedback} role="alert">{error}</div>}
      </div>
      <div className={styles.tradingActions}>
        <button type="button" onClick={() => { setRows([emptyRow]); setFees(""); }}>Clear fields</button>
        <button type="submit" disabled={disabled} className={styles.primary}>
          {removing ? "Remove data" : "Apply data"}
        </button>
      </div>
    </form>
  </dialog>;
}
