import { useEffect, useRef, useState } from "react";
import { editedVolume, projectNames, type ProjectStats, type WrappedProject } from "@/lib/farm-wrapped";
import { txAtoms, txUsd } from "@/lib/txflow-wallet";
import { Icon, ProjectIcon } from "./icons";
import styles from "./wrapped.module.css";

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 0 });

export function VolumeEditor({ id, project, total, apply, close }: {
  id: WrappedProject; project?: ProjectStats; total: string;
  apply: (value: string | undefined) => void; close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const current = project?.volume ?? "0";
  const original = project?.scannedVolume ?? current;
  const [add, setAdd] = useState(false);
  const [input, setInput] = useState(project ? current : "");
  const value = editedVolume(input, add ? current : "0");
  const invalid = input.trim() !== "" && value === null;
  const newTotal = value !== null ? txUsd(txAtoms(total) - txAtoms(current) + txAtoms(value)) : null;

  useEffect(() => { dialog.current?.showModal(); }, []);
  useEffect(() => { field.current?.focus(); field.current?.select(); }, [add]);

  function save(next: string) {
    dialog.current?.close();
    apply(next === original ? undefined : next);
  }

  return <dialog ref={dialog} className={styles.tradingEditor} aria-labelledby="volume-title" onClose={close} data-lenis-prevent="">
    <form onSubmit={event => {
      event.preventDefault();
      if (value !== null && value !== current) save(value);
    }}>
      <button type="button" className={styles.close} aria-label="Close" onClick={() => dialog.current?.close()}><Icon name="close" /></button>
      <h2 id="volume-title" className={styles.tradingTitle}><ProjectIcon id={id} />{projectNames[id]} volume</h2>
      <p>Fees, the most traded token and market volumes come from the scan.</p>
      <div className={styles.marketFields}>
        <div className={styles.volumeModes} role="group" aria-label="Volume adjustment">
          <button type="button" aria-pressed={!add} onClick={() => {
            if (add) { setAdd(false); setInput(current); }
          }}>Set total</button>
          <button type="button" aria-pressed={add} onClick={() => {
            if (!add) { setAdd(true); setInput(""); }
          }}>Add volume</button>
        </div>
        <label className={styles.feesField}>{add ? "Volume to add (USD)" : "Total volume (USD)"}
          <input ref={field} value={input} onChange={event => setInput(event.target.value)} inputMode="decimal"
            placeholder="0.00" autoComplete="off" aria-invalid={invalid} aria-describedby="volume-feedback" />
        </label>
        <div id="volume-feedback" className={styles.feedback} role="alert">
          {invalid && (add ? "Enter a positive USD amount." : "Enter a USD amount of zero or more.")}
        </div>
        <dl className={styles.volumeTotals} aria-live="polite">
          {project?.scannedVolume !== undefined && <><dt>Scanned volume</dt><dd>{usd.format(Number(original))}</dd></>}
          <dt>Current volume</dt><dd>{usd.format(Number(current))}</dd>
          <dt>New volume</dt><dd className={styles.newVolume}>{value === null ? "—" : usd.format(Number(value))}</dd>
          <dt>All projects</dt><dd>{newTotal === null ? "—" : usd.format(Number(newTotal))}</dd>
        </dl>
      </div>
      <div className={styles.tradingActions}>
        {project?.scannedVolume !== undefined
          ? <button type="button" title={usd.format(Number(original))} onClick={() => save(original)}>Reset to scan</button>
          : <button type="button" onClick={() => dialog.current?.close()}>Cancel</button>}
        <button type="submit" className={styles.primary} disabled={value === null || value === current}>Apply volume</button>
      </div>
    </form>
  </dialog>;
}
