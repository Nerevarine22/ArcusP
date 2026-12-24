"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  acceptsWallet, buildWrappedReport, parseWallets, parseWrappedPoints, pointUnit, projectNames, wrappedProjects,
  type CardId, type ManualPoints, type ManualProject, type ManualTrading, type WalletScan, type WrappedProject, type WrappedReport,
} from "@/lib/farm-wrapped";
import { cardFilename, downloadCards, example, feeLabel, hasVolume, marketRows, png, pointLabel, projectValue, renderCard, volumeLabel, type CardView } from "./cards";
import { Icon, ProjectIcon } from "./icons";
import { scanWallets } from "./scan";
import { TradingEditor } from "./trading-editor";
import styles from "./wrapped.module.css";

type Result = { report: WrappedReport; scans: WalletScan[]; at: number; selected: WrappedProject[] };
type EditControls = {
  points: ManualPoints; trading: ManualTrading; extendedEnabled: boolean;
  editPoints: (ids: WrappedProject[]) => void; editTrading: (ids: ManualProject[]) => void;
};

type ViewControls = { view: CardView; setView: (next: CardView) => void };

function Header({ extendedEnabled }: { extendedEnabled: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  return <header className={styles.header}>
    <Link href="/" className={styles.brand} aria-label="Perp tools">
      <svg width="30" height="30" viewBox="0 0 30 30" fill="currentColor" aria-hidden="true">
        <path d="M1 20h6v8H1zm10-6h6v14h-6zm10-6h6v20h-6z" />
        <path d="m2 13 9-8 6 2 7-6" fill="none" stroke="currentColor" strokeWidth="2.6" />
      </svg>
      Perp tools<span>.</span>
    </Link>
    <nav>
      <button type="button" aria-label="How it works" onClick={() => dialog.current?.showModal()}><Icon name="help" size={17} /> How it works</button>
      <Link href="/" aria-label="All projects"><Icon name="grid" size={16} /> All projects</Link>
    </nav>
    <dialog ref={dialog} className={styles.help} aria-labelledby="wrapped-help" data-lenis-prevent="">
      <button type="button" onClick={() => dialog.current?.close()} aria-label="Close"><Icon name="close" /></button>
      <h2 id="wrapped-help">How it works</h2>
      <h3>Public addresses</h3>
      <p>Arcus, TxFlow, RISEx and Hyperliquid use EVM addresses. BULK uses Solana addresses. Pacifica accepts both EVM and Solana addresses. Enter each Pacifica subaccount separately.</p>
      <p>The server sends each public address to the selected services that support it. This page keeps results in memory and leaves addresses off every card. No signature is required.</p>
      <h3>Trading activity in 2026</h3>
      <p>Volume is the sum of executed size times price in USD. A fill is one execution, so an order can have several fills. Each UTC day with a fill counts once, even across wallets and projects.</p>
      <p>Arcus covers subaccounts 0–9. Pacifica includes perpetual trades only. A partial card includes only the records we could load.</p>
      <h3>Hyperliquid markets</h3>
      <p>The Hyperliquid card combines native perpetuals, Entropy IO (io:) and trade.xyz (xyz:). Each fill counts once, regardless of which app you used. Spot and other deployments are excluded.</p>
      <p>Hyperliquid can limit the available history. On partial cards, a dash means we found no fills for that group in the records we could load. Manual points apply to Entropy only.</p>
      <h3>Fees and favorite tokens</h3>
      <p>Fees paid include positive execution fees in USD and USDC before rebates. Funding and other currencies are excluded. A favorite token has the most trading volume in USD across the selected wallets. Ties are sorted alphabetically.</p>
      <h3>Downloads</h3>
      <p>Download PNG saves the current card. The ZIP contains the summary and all project cards. Select Breakdown to include project details on the summary.</p>
      <h3>Project points</h3>
      <p>Enter one total per project across all wallets. Points stay in this tab and appear on each project card. Select Breakdown to show them on the summary. Cards with points alone use the breakdown automatically.</p>
      <h3>Variational Omni and Extended</h3>
      <p>Use Manual trades to enter fees and volume by token for Variational Omni{!extendedEnabled && " and Extended"}. Fills, active days and streaks use wallet history only.</p>
      {extendedEnabled && <p>Extended includes perpetual trades and Xpoints for configured accounts. Manual Xpoints override the API total.</p>}
    </dialog>
  </header>;
}

function EditButtons({ selected, controls, disabled, reset }: {
  selected: WrappedProject[]; controls: EditControls; disabled: boolean; reset: () => void;
}) {
  const count = selected.filter(id => controls.points[id] !== undefined).length;
  const manual = (["variational", "extended"] as const).filter(id => selected.includes(id) && (id !== "extended" || !controls.extendedEnabled));
  return <div className={styles.editButtons}>
    <button type="button" className={styles.pointsButton} aria-haspopup="dialog" disabled={disabled || !selected.length}
      onClick={() => { reset(); controls.editPoints(selected); }}>
      <Icon name="points" />{count ? "Edit points" : "Add points"}{count > 0 && <span>{count}</span>}
      <Icon name="next" size={16} />
    </button>
    {manual.length > 0 && <button type="button" className={styles.pointsButton} aria-haspopup="dialog" disabled={disabled}
      onClick={() => { reset(); controls.editTrading(manual); }}>
      <Icon name="trade" size={16} />{manual.some(id => controls.trading[id]) ? "Edit trades" : "Manual trades"}
      <Icon name="next" size={16} />
    </button>}
  </div>;
}

function PointEditor({ selected, points, apply, close }: {
  selected: WrappedProject[]; points: ManualPoints; apply: (values: ManualPoints) => void; close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const ids = wrappedProjects.filter(id => selected.includes(id));
  const [draft, setDraft] = useState<Record<string, string>>(() =>
    Object.fromEntries(ids.map(id => [id, String(points[id] ?? "")])));
  useEffect(() => { dialog.current?.showModal(); }, []);
  const next = { ...points };
  const invalid: WrappedProject[] = [];
  for (const id of ids) {
    const value = parseWrappedPoints(draft[id] ?? "");
    if (value === null) invalid.push(id);
    else if (value === undefined) delete next[id];
    else next[id] = value;
  }
  return <dialog ref={dialog} className={styles.pointEditor} aria-labelledby="points-title" onClose={close} data-lenis-prevent="">
    <form onSubmit={event => {
      event.preventDefault();
      if (invalid.length) return;
      dialog.current?.close();
      apply(next);
    }}>
      <button type="button" className={styles.close} aria-label="Close" onClick={() => dialog.current?.close()}><Icon name="close" /></button>
      <h2 id="points-title">Project points</h2>
      <p>Enter one total per project across all wallets. Use a dot or comma for decimals and omit thousands separators.</p>
      <div className={styles.pointFields}>
        {ids.map(id => <div key={id}>
          <label htmlFor={"points-" + id}><ProjectIcon id={id} />{id === "entropy" ? pointUnit(id) : projectNames[id] + " " + pointUnit(id)}</label>
          <input id={"points-" + id} inputMode="decimal" autoComplete="off" spellCheck={false}
            value={draft[id] ?? ""} placeholder="Optional"
            aria-invalid={invalid.includes(id)} aria-describedby={invalid.includes(id) ? "points-error" : undefined}
            onChange={event => setDraft({ ...draft, [id]: event.target.value })} />
        </div>)}
      </div>
      {invalid.length > 0 && <div id="points-error" role="alert" className={styles.feedback}>
        Enter zero or a positive number with up to 15 digits and 6 decimal places.
      </div>}
      <div className={styles.pointActions}>
        <button type="button" onClick={() => setDraft({})}>Clear all</button>
        <button type="submit" disabled={!!invalid.length} className={styles.primary}>Apply points</button>
      </div>
    </form>
  </dialog>;
}

function WalletForm({ onResult, controls }: { onResult: (result: Result) => void; controls: EditControls }) {
  const [input, setInput] = useState("");
  const [selected, setSelected] = useState<WrappedProject[]>([...wrappedProjects]);
  const [message, setMessage] = useState("");
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const controller = useRef<AbortController | null>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const { wallets, duplicates, invalid } = parseWallets(input);
  const manualSources = [
    selected.includes("variational") && "Variational Omni",
    selected.includes("extended") && !controls.extendedEnabled && "Extended",
  ].filter(Boolean).join(" and ");
  useEffect(() => () => controller.current?.abort(), []);

  async function paste() {
    try {
      const value = await navigator.clipboard.readText();
      setInput(current => [current.trim(), value.trim()].filter(Boolean).join("\n"));
      setMessage("");
    } catch {
      setMessage("Paste your addresses directly into the field.");
    }
    field.current?.focus();
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (progress) return;
    if (!selected.length) return setMessage("Select at least one project.");
    const sources = selected.filter(id => id !== "variational" && (id !== "extended" || controls.extendedEnabled));
    const entered = selected.some(id => controls.points[id] !== undefined || ((id === "variational" || id === "extended") && controls.trading[id]));
    if (!sources.length && !entered) return setMessage("Add points or manual trades for the selected projects.");
    if (invalid.length || (!wallets.length && !entered)) {
      setMessage(invalid.length
        ? "Address " + invalid[0] + " is invalid. Use a public EVM or Solana address."
        : "Enter a public wallet address, points or manual trades.");
      field.current?.focus();
      return;
    }
    const skipped = sources.length && wallets.find(wallet => !sources.some(project => acceptsWallet(project, wallet)));
    if (skipped) return setMessage(skipped.startsWith("0x")
      ? "Select an EVM project for the 0x addresses." : "Select BULK or Pacifica for the Solana addresses.");

    setMessage("");
    const request = new AbortController();
    controller.current = request;
    try {
      const scans = wallets.length && sources.length ? await scanWallets(wallets, sources, request.signal, (done, total) => setProgress({ done, total })) : [];
      if (request.signal.aborted) return;
      const report = buildWrappedReport(scans, controls.points, selected, controls.trading);
      if (report.projects.length) {
        onResult({ report, scans, at: Date.now(), selected });
      } else {
        const incomplete = selected.filter(id => scans.some(({ scan }) => scan.project === id && scan.status !== "complete"));
        setMessage(incomplete.length
          ? "No activity found in the available records. Could not fully check " + incomplete.map(id => projectNames[id]).join(", ") + ". Try again."
          : "No activity found. You can add points manually to create cards.");
      }
    } catch {
      if (!request.signal.aborted) setMessage("Could not load activity. Try again.");
    } finally {
      if (controller.current === request) setProgress(null);
    }
  }

  return <form onSubmit={submit} className={styles.form}>
    <h1>Farm Wrapped <span>2026</span></h1>
    <p className={styles.intro}>Create a summary and a card for each project with your trading volume, fees and points.</p>
    <div className={styles.legend}>
      <label htmlFor="wallets"><Icon name="wallet" />Wallet addresses</label>
      {wallets.length > 0 && <span className={styles.count}>{wallets.length}</span>}
      {input && <button type="button" disabled={!!progress} onClick={() => { setInput(""); setMessage(""); }}>Clear</button>}
      <button type="button" disabled={!!progress} onClick={paste}><Icon name="paste" size={15} /> Paste</button>
    </div>
    <textarea id="wallets" ref={field} spellCheck={false} autoComplete="off" autoCapitalize="off" data-lenis-prevent=""
      aria-describedby="wrapped-feedback" placeholder="Enter EVM or Solana addresses, one per line"
      value={input} readOnly={!!progress} onChange={event => { setInput(event.target.value); setMessage(""); }} />
    <div className={styles.legend}>
      <span id="wrapped-projects"><Icon name="stack" />Projects</span>
      <span className={styles.count}>{selected.length} / {wrappedProjects.length}</span>
      <button type="button" disabled={!!progress} onClick={() => {
        setSelected(selected.length === wrappedProjects.length ? [] : [...wrappedProjects]);
        setMessage("");
      }}>{selected.length === wrappedProjects.length ? "Deselect all" : "Select all"}</button>
    </div>
    <div className={styles.choices} role="group" aria-labelledby="wrapped-projects">
      {wrappedProjects.map(id => {
        const chosen = selected.includes(id);
        return <button type="button" key={id} disabled={!!progress} aria-pressed={chosen}
          title={id === "entropy" ? "Hyperliquid, Entropy IO and trade.xyz perpetuals" : undefined} onClick={() => {
          setSelected(chosen ? selected.filter(key => key !== id) : [...selected, id]);
          setMessage("");
        }}>
          <span>
            <ProjectIcon id={id} />
            {id === "entropy" && <><ProjectIcon id="io" /><ProjectIcon id="xyz" /></>}
            {chosen && <i><Icon name="check" size={10} /></i>}
          </span>
          {id === "entropy" ? "Hyperliquid & HIP-3" : projectNames[id]}
        </button>;
      })}
    </div>
    <EditButtons selected={selected} controls={controls} disabled={!!progress} reset={() => setMessage("")} />
    {(manualSources || selected.includes("extended")) && <p className={styles.sourceHint}>
      <Icon name="info" size={15} />
      <span>{manualSources && "Enter trades manually for " + manualSources + ". "}
        {selected.includes("extended") && controls.extendedEnabled && "Extended checks configured accounts only."}</span>
    </p>}
    <div id="wrapped-feedback" role="status" className={styles.feedback}>
      {message || (duplicates > 0 && "Repeated addresses count once.")}
    </div>
    <button type="submit" disabled={!!progress} className={styles.primary}>
      {progress ? <><span className={styles.progress} aria-hidden="true" style={{ transform: "scaleX(" + progress.done / progress.total + ")" }} />
        <span role="status">Checking wallets · {progress.done} / {progress.total}</span></>
        : <>Generate cards <Icon name="arrow" size={21} /></>}
    </button>
    {progress
      ? <button type="button" className={styles.cancel} onClick={() => controller.current?.abort()}>Cancel</button>
      : <p className={styles.privacy}><Icon name="lock" size={15} /> Wallet addresses stay off your cards.</p>}
  </form>;
}

function useCardArchive(report: WrappedReport, at: number | null, view: CardView) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function saveAll() {
    setMessage("");
    setBusy(true);
    try { await downloadCards(report, at, view); }
    catch { setMessage("Could not create the ZIP. Try downloading individual cards."); }
    finally { setBusy(false); }
  }
  return { busy, message, saveAll, reset: () => setMessage("") };
}

function SampleArchive({ view }: { view: CardView }) {
  const { busy, message, saveAll } = useCardArchive(example, null, view);
  return <>
    <button type="button" disabled={busy} onClick={saveAll} title="Download all sample cards (.zip)">
      <Icon name="stack" />{busy ? "Preparing ZIP…" : "Download ZIP"}
    </button>
    {message && <div role="alert" className={styles.feedback}>{message}</div>}
  </>;
}

function CardList({ result, current, select, edit, controls, view }: {
  result: Result; current: CardId; select: (id: CardId) => void; edit: () => void; controls: EditControls; view: CardView;
}) {
  const { report, scans, at } = result;
  const summaryValue = hasVolume(report.total) ? volumeLabel(report.total.volume) : "Summary";
  const { busy, message, saveAll, reset } = useCardArchive(report, at, view);
  const ids = wrappedProjects.filter(id => scans.some(({ scan }) => scan.project === id) || report.projects.some(row => row.id === id));
  return <div className={styles.results}>
    <div>
      <button type="button" className={styles.edit} onClick={edit}><Icon name="back" /> Edit wallets</button>
      <h1>Farm Wrapped <span>2026</span></h1>
      <p className={styles.intro} role="status">{report.projects.length + 1} cards{report.total.wallets === 0 && " from manual entries"}</p>
      <EditButtons selected={result.selected} controls={controls} disabled={busy} reset={reset} />
    </div>
    <div className={styles.list}>
      {(["all" as const, ...ids]).map(id => {
        const project = report.projects.find(row => row.id === id);
        const scansForId = scans.filter(row => row.scan.project === id);
        const missing = scansForId.some(row => row.scan.status !== "complete");
        const partial = id === "all" ? report.total.partial : project?.partial;
        return <button key={id} type="button" aria-pressed={current === id} disabled={id !== "all" && !project} onClick={() => select(id)}>
          {id === "all" ? <span className={styles.allIcon}><Icon name="stack" /></span> : <ProjectIcon id={id} />}
          {projectNames[id]}
          {partial && <small>Partial</small>}
          <span>{id === "all" ? summaryValue : project ? projectValue(project) : missing ? "Unavailable" : "No activity"}
            {project && hasVolume(project) && pointLabel(project) && <strong>{pointLabel(project)}</strong>}
          </span>
          {(project || id === "all") && <Icon name="next" size={16} />}
        </button>;
      })}
    </div>
    {report.total.partial && <p className={styles.warning}>Some records, fees or tickers are missing. Totals and favorites use available data.</p>}
    <button type="button" className={styles.primary} disabled={busy} onClick={saveAll}>
      <Icon name="download" />{busy ? "Preparing cards…" : "Download all cards (.zip)"}
    </button>
    <div role="status" className={styles.feedback}>{message}</div>
  </div>;
}

function Deck({ result, current, select, view, setView }: ViewControls & {
  result: Result | null; current: CardId; select: (id: CardId) => void;
}) {
  const report = result?.report ?? example;
  const canToggle = current === "all" && hasVolume(report.total);
  const at = result?.at ?? null;
  const ids: CardId[] = ["all", ...report.projects.map(row => row.id)];
  const index = ids.indexOf(current);
  const [rendered, setRendered] = useState<{ blob: Blob; url: string; id: CardId; report: WrappedReport; view: CardView } | null>(null);
  const image = rendered?.id === current && rendered.report === report && rendered.view === view ? rendered : null;
  // Keep the preceding card visible while the next PNG renders, never across reports.
  const visible = rendered?.report === report ? rendered : null;
  const [error, setError] = useState(false);
  const [copyState, setCopyState] = useState("");
  const touch = useRef<{ x: number; y: number } | null>(null);
  const preview = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (rendered) return () => URL.revokeObjectURL(rendered.url);
  }, [rendered]);
  useEffect(() => {
    let active = true;
    setCopyState("");
    setError(false);
    renderCard(report, current, at, view).then(png).then(blob => {
      if (!active) return;
      setRendered({ url: URL.createObjectURL(blob), blob, id: current, report, view });
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [current, report, at, view]);

  async function copy() {
    if (!image) return;
    try {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": image.blob })]);
      setCopyState("Copied");
    } catch { setCopyState("Use PNG download"); }
  }
  const next = (change: number) => select(ids[(index + change + ids.length) % ids.length]);
  const pngLink = <a href={image?.url} download={cardFilename(current, at)} aria-disabled={!image}
    onClick={event => event.stopPropagation()}><Icon name="download" />Download PNG</a>;
  const currentProject = report.projects.find(row => row.id === current);
  const summary = currentProject ?? report.total;
  const description = (canToggle && !view.breakdown ? [
    result ? "" : "Sample", "All projects", summary.partial && "partial data",
    volumeLabel(summary.volume) + " total trading volume", report.projects.map(row => projectNames[row.id]).join(", "),
    result && summary.manualTrading && "manual data",
  ] : [
    result ? "" : "Sample", projectNames[current], summary.partial && "partial data",
    hasVolume(summary) && volumeLabel(summary.volume) + " trading volume",
    ...marketRows(currentProject ?? (report.projects.length === 1 ? report.projects[0] : undefined))
      .map(row => row.name + " " + (row.value === "—" ? "no data" : row.value)),
    summary.feesPaid !== null && feeLabel(summary.feesPaid) + " fees paid",
    summary.favoriteToken && "Favorite token " + summary.favoriteToken,
    summary.fills && summary.fills + " fills on " + summary.days + " days",
    currentProject && summary.fills && "Longest streak of " + summary.streak + " days, highest volume in " + summary.peakMonth,
    currentProject && pointLabel(currentProject),
    current === "all" && report.projects.map(row =>
      [projectNames[row.id], hasVolume(row) && volumeLabel(row.volume), pointLabel(row),
        row.feesPaid !== null && feeLabel(row.feesPaid) + " fees", row.favoriteToken].filter(Boolean).join(" ")
    ).join(", "),
    summary.manualTrading ? "manual data" : (currentProject ? [currentProject] : report.projects).some(row => row.manualPoints !== undefined) && "manual points",
  ]).filter(Boolean).join(", ");

  return <section id="wrapped-preview" className={styles.deck} aria-label={result ? "Your cards" : "Example cards"}
    onKeyDown={event => {
      if (preview.current?.open || event.altKey || event.metaKey || event.ctrlKey) return;
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        next(event.key === "ArrowLeft" ? -1 : 1);
      }
    }}>
    <div className={styles.stack} data-project={current}
      onTouchStart={event => {
        const finger = event.touches[0];
        touch.current = event.touches.length === 1 ? { x: finger.clientX, y: finger.clientY } : null;
      }}
      onTouchCancel={() => { touch.current = null; }}
      onTouchEnd={event => {
        if (touch.current === null) return;
        const dx = event.changedTouches[0].clientX - touch.current.x;
        const dy = event.changedTouches[0].clientY - touch.current.y;
        if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy)) next(dx < 0 ? 1 : -1);
        touch.current = null;
      }}>
      <div className={styles.orbit} aria-hidden="true"><i /><i /><i /></div>
      <div className={styles.card} aria-live="polite" aria-busy={!image && !error}>
        {error ? <p role="alert">Could not render this card. Reload the page to try again.</p>
          : visible ? <img key={visible.url} src={visible.url} width={1080} height={1350} alt={image ? description : ""} />
            : <span className={styles.loader} aria-label="Rendering card" />}
      </div>
    </div>
    <div className={styles.toolbar}>
      <div className={styles.pager}>
        <button type="button" onClick={() => next(-1)} aria-label="Previous card"><Icon name="previous" /></button>
        <div>
          <span aria-live="polite">{result ? projectNames[current] : "Sample cards"} <b>{index + 1} / {ids.length}</b></span>
          <div className={styles.dots}>{ids.map(id => <button key={id} type="button" aria-label={"Show " + projectNames[id] + " card"}
            aria-pressed={id === current} onClick={() => select(id)} />)}</div>
        </div>
        <button type="button" onClick={() => next(1)} aria-label="Next card"><Icon name="next" /></button>
      </div>
      <div className={styles.cardTools} role="group" aria-label="Card preview controls">
        {canToggle && <button type="button" aria-pressed={view.breakdown} title="Show project statistics on the summary"
          onClick={() => setView({ ...view, breakdown: !view.breakdown })}><Icon name="grid" size={16} />Breakdown</button>}
        <button type="button" aria-label="Enlarge card" title="Enlarge card" disabled={!image}
          onClick={() => preview.current?.showModal()}><Icon name="expand" size={18} /></button>
      </div>
    </div>
    <dialog ref={preview} className={styles.largeCard} aria-label="Card preview" data-lenis-prevent=""
      onClick={() => preview.current?.close()}>
      <button type="button" aria-label="Close preview"><Icon name="close" /></button>
      {image && <img src={image.url} width={1080} height={1350} alt={description} />}
      {pngLink}
    </dialog>
    <div className={styles.actions}>
      {pngLink}
      {result
        ? <button type="button" disabled={!image} onClick={copy}><Icon name="copy" />{copyState || "Copy image"}</button>
        : <SampleArchive view={view} />}
    </div>
  </section>;
}

export default function FarmWrapped({ extendedEnabled }: { extendedEnabled: boolean }) {
  const [result, setResult] = useState<Result | null>(null);
  const [current, select] = useState<CardId>("all");
  const [points, setPoints] = useState<ManualPoints>({});
  const [view, setView] = useState<CardView>({ style: "horizon", breakdown: false });
  const [trading, setTrading] = useState<ManualTrading>({});
  const [manual, editTrading] = useState<ManualProject[] | null>(null);
  const [editing, editPoints] = useState<WrappedProject[] | null>(null);
  const controls = { points, editPoints, extendedEnabled, trading, editTrading };
  function applyValues(values: ManualPoints, trades: ManualTrading) {
    setPoints(values);
    setTrading(trades);
    if (!result) return;
    const report = buildWrappedReport(result.scans, values, result.selected, trades);
    if (!report.projects.length) return changeResult(null);
    if (current !== "all" && !report.projects.some(row => row.id === current)) select("all");
    setResult({ ...result, report });
  }
  function changeResult(next: Result | null) {
    select("all");
    setResult(next);
    if (window.matchMedia("(max-width: 900px)").matches) window.scrollTo({ top: 0 });
  }
  function pickCard(id: CardId) {
    select(id);
    if (window.matchMedia("(max-width: 900px)").matches) {
      document.getElementById("wrapped-preview")?.scrollIntoView({ block: "center" });
    }
  }
  return <div className={styles.page} data-style={view.style}>
    <Header extendedEnabled={extendedEnabled} />
    <main className={styles.main}>
      <div className={styles.controls}>
        <div hidden={!!result}><WalletForm onResult={changeResult} controls={controls} /></div>
        {result && <CardList result={result} current={current} select={pickCard} edit={() => changeResult(null)} controls={controls} view={view} />}
      </div>
      <Deck result={result} current={current} select={select} view={view} setView={setView} />
    </main>
    {editing && <PointEditor selected={editing} points={points} apply={values => applyValues(values, trading)} close={() => editPoints(null)} />}
    {manual && <TradingEditor projects={manual} trading={trading} apply={values => applyValues(points, values)} close={() => editTrading(null)} />}
  </div>;
}
