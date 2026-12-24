"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  acceptsWallet, buildWrappedReport, parseWallets, parseWrappedPoints, pointUnit, projectNames, wrappedProjects,
  type CardId, type ManualPoints, type WalletScan, type WrappedProject, type WrappedReport,
} from "@/lib/farm-wrapped";
import { cardFilename, cardIds, downloadCards, example, feeLabel, hasVolume, marketRows, png, pointLabel, projectValue, renderCard, volumeLabel, type CardView } from "./cards";
import { Icon, ProjectIcon } from "./icons";
import { cardHeight, cardWidth, posterVolume, storyHeight, tokenRows, volumeHighlight } from "./card-format";
import { scanWallets } from "./scan";
import styles from "./wrapped.module.css";

type Result = { report: WrappedReport; scans: WalletScan[]; at: number; selected: WrappedProject[] };
type EditControls = {
  points: ManualPoints;
  editTotals: (ids: WrappedProject[]) => void;
};

type ViewControls = { view: CardView; setView: (next: CardView) => void };

function Header() {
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
      <p>Longest streak counts consecutive active days. Peak month is the month with the highest recorded trading volume.</p>
      <p>Reports with two or more projects include a summary card. Each axis shows one project's trading volume. The outer ring represents the highest project volume. Comparisons with fewer than three recorded volumes use bars. A dash means the volume is unavailable.</p>
      <h3>Hyperliquid markets</h3>
      <p>The Hyperliquid card combines native perpetuals, Entropy IO (io:) and trade.xyz (xyz:). Select Breakdown to see their separate volumes. Each fill counts once, regardless of which app you used. Spot and other deployments are excluded.</p>
      <p>Hyperliquid can limit the available history. On partial cards, a dash means we found no fills for that group in the records we could load. Manual points apply to Entropy only.</p>
      <h3>Fees and favorite tokens</h3>
      <p>Fees paid include positive execution fees in USD and USDC before rebates. Funding and other currencies are excluded.</p>
      <p>Breakdown shows up to three tokens ranked by USD volume across the selected wallets. The first is your favorite. Ties are sorted alphabetically. Each share uses the full recorded volume for that project, including other tokens.</p>
      <p>In Breakdown the highlighted percentage shows the leading token's share of volume. On Hyperliquid, a larger market group can take its place. Partial cards use only the records loaded.</p>
      <h3>Downloads</h3>
      <p>Download PNG saves the current card. For multiple projects, you can download all cards in a ZIP. Choose 9:16 for Stories (1080 × 1920). The default size is 1080 × 2050.</p>
      <p>Breakdown adds detailed statistics and full dollar amounts for volumes of $1 million or more. Both settings apply to the preview and downloads.</p>
      <h3>Project points</h3>
      <p>Enter one total per project across all wallets. Points stay in this tab. Select Breakdown to include them on the summary and project cards. If there is no trading volume, the cards show points automatically.</p>
    </dialog>
  </header>;
}

function TotalsButton({ selected, controls, disabled, reset }: {
  selected: WrappedProject[]; controls: EditControls; disabled: boolean; reset: () => void;
}) {
  const count = selected.filter(id => controls.points[id] !== undefined).length;
  return <button type="button" className={styles.pointsButton} aria-haspopup="dialog" disabled={disabled || !selected.length}
    onClick={() => { reset(); controls.editTotals(selected); }}>
    <Icon name="points" />Project points{count > 0 && <span>{count}</span>}
    <Icon name="next" size={16} />
  </button>;
}

function TotalsEditor({ selected, points, report, apply, close }: {
  selected: WrappedProject[]; points: ManualPoints; report?: WrappedReport;
  apply: (points: ManualPoints) => void; close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const ids = wrappedProjects.filter(id => selected.includes(id));
  const [draft, setDraft] = useState<Record<string, string>>(() => Object.fromEntries(ids.map(id => [id, String(points[id] ?? "")])));
  useEffect(() => { dialog.current?.showModal(); }, []);
  const next = { ...points };
  const invalid: string[] = [];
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
      <p>Enter one 2026 total per project across all wallets. Clear a field to use the available project data.</p>
      <div className={styles.pointFields}>
        <div aria-hidden="true"><span>Project</span><span>Points</span></div>
        {ids.map(id => {
          const row = report?.projects.find(item => item.id === id);
          const unit = pointUnit(id);
          const name = projectNames[id];
          return <div key={id}>
            <span><ProjectIcon id={id} /><span>{name}{unit !== "points" && <small>{unit}</small>}</span></span>
            <input id={"points-" + id} aria-label={id === "entropy" ? unit : name + " " + unit}
              inputMode="decimal" autoComplete="off" spellCheck={false} value={draft[id] ?? ""}
              placeholder={row?.points !== undefined ? String(row.points) : "Optional"}
              aria-invalid={invalid.includes(id)} aria-describedby={invalid.includes(id) ? "points-error" : undefined}
              onChange={event => setDraft({ ...draft, [id]: event.target.value })} />
          </div>;
        })}
      </div>
      {invalid.length > 0 && <div id="points-error" role="alert" className={styles.feedback}>
        Enter zero or more, with up to 15 digits and 6 decimal places. Omit thousands separators.
      </div>}
      <div className={styles.pointActions}>
        <button type="button" onClick={() => setDraft({})}>Clear all</button>
        <button type="submit" disabled={!!invalid.length} className={styles.primary}>Apply totals</button>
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
    const entered = selected.some(id => controls.points[id] !== undefined);
    if (invalid.length || (!wallets.length && !entered)) {
      setMessage(invalid.length
        ? "Address " + invalid[0] + " is invalid. Use a public EVM or Solana address."
        : "Enter a public wallet address or project points.");
      field.current?.focus();
      return;
    }
    const skipped = wallets.find(wallet => !selected.some(project => acceptsWallet(project, wallet)));
    if (skipped) return setMessage(skipped.startsWith("0x")
      ? "Select an EVM project for the 0x addresses." : "Select BULK or Pacifica for the Solana addresses.");

    setMessage("");
    const request = new AbortController();
    controller.current = request;
    try {
      const scans = wallets.length ? await scanWallets(wallets, selected, request.signal, (done, total) => setProgress({ done, total })) : [];
      if (request.signal.aborted) return;
      const report = buildWrappedReport(scans, controls.points, selected);
      if (report.projects.length) {
        onResult({ report, scans, at: Date.now(), selected });
      } else {
        const incomplete = selected.filter(id => scans.some(({ scan }) => scan.project === id && scan.status !== "complete"));
        setMessage(incomplete.length
          ? "No activity found in the available records. Could not fully check " + incomplete.map(id => projectNames[id]).join(", ") + ". Try again."
          : "No activity found. Enter project points to create cards.");
      }
    } catch {
      if (!request.signal.aborted) setMessage("Could not load activity. Try again.");
    } finally {
      if (controller.current === request) setProgress(null);
    }
  }

  return <form onSubmit={submit} className={styles.form}>
    <h1>Farm Wrapped <span>2026</span></h1>
    <p className={styles.intro}>Create cards with your trading volume, fees and favorite token. Select Breakdown for points and trading details.</p>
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
    <TotalsButton selected={selected} controls={controls} disabled={!!progress} reset={() => setMessage("")} />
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
  const cards = cardIds(report);
  const ids: CardId[] = wrappedProjects.filter(id => scans.some(({ scan }) => scan.project === id) || cards.includes(id));
  if (cards.includes("all")) ids.unshift("all");
  return <div className={styles.results}>
    <div>
      <button type="button" className={styles.edit} onClick={edit}><Icon name="back" /> Edit wallets</button>
      <h1>Farm Wrapped <span>2026</span></h1>
      <p className={styles.intro} role="status">{cards.length === 1 ? "1 card" : cards.length + " cards"}{report.total.wallets === 0 && " from manual entries"}</p>
      <TotalsButton selected={result.selected} controls={controls} disabled={busy} reset={reset} />
    </div>
    <div className={styles.list}>
      {ids.map(id => {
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
    {cards.length > 1 && <button type="button" className={styles.primary} disabled={busy} onClick={saveAll}>
      <Icon name="download" />{busy ? "Preparing cards…" : "Download all cards (.zip)"}
    </button>}
    <div role="status" className={styles.feedback}>{message}</div>
  </div>;
}

function Deck({ result, current, select, view, setView }: ViewControls & {
  result: Result | null; current: CardId; select: (id: CardId) => void;
}) {
  const report = result?.report ?? example;
  const height = view.story ? storyHeight : cardHeight;
  const at = result?.at ?? null;
  const ids = cardIds(report);
  const index = ids.indexOf(current);
  const [rendered, setRendered] = useState<{ blob: Blob; url: string; id: CardId; report: WrappedReport; view: CardView } | null>(null);
  const image = rendered?.id === current && rendered.report === report && rendered.view === view ? rendered : null;
  // Keep the preceding card visible while the next PNG renders, never across reports.
  const visible = rendered?.report === report && !!rendered.view.story === !!view.story ? rendered : null;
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
  const pngLink = <a href={image?.url} download={cardFilename(current, at, view.story)} aria-disabled={!image}
    onClick={event => event.stopPropagation()}><Icon name="download" />Download PNG</a>;
  const currentProject = report.projects.find(row => row.id === current);
  const summary = currentProject ?? report.total;
  const canToggle = hasVolume(summary);
  const cover = current === "all" && canToggle && !view.breakdown;
  const showPoints = view.breakdown || !canToggle;
  const highlight = view.breakdown && currentProject && volumeHighlight(currentProject);
  const description = (cover ? [
    result ? "" : "Sample", "All projects", summary.partial && "partial data",
    volumeLabel(summary.volume) + " total trading volume",
    summary.feesPaid === null ? "Total fees unavailable" : feeLabel(summary.feesPaid) + " total fees paid",
    summary.favoriteToken && "Favorite token " + summary.favoriteToken,
    report.projects.map(row => projectNames[row.id] + " " + (hasVolume(row) ? volumeLabel(row.volume) : "volume unavailable")).join(", "),
    result && summary.manualTrading && "manual data",
  ] : [
    result ? "" : "Sample", projectNames[current], summary.partial && "partial data",
    canToggle && (view.breakdown ? volumeLabel(summary.volume) : posterVolume(summary.volume)) + " trading volume",
    highlight && highlight.value + " " + highlight.label,
    ...marketRows(view.breakdown ? currentProject : undefined)
      .map(row => row.name + " " + (row.value === "—" ? "no data" : row.value)),
    summary.feesPaid !== null && feeLabel(summary.feesPaid) + " fees paid",
    summary.favoriteToken && "Favorite token " + summary.favoriteToken,
    ...(view.breakdown && currentProject
      ? tokenRows(summary).map(row => row.token + " " + row.value + " (" + row.percentage + ")") : []),
    view.breakdown && summary.fills && summary.fills + " fills on " + summary.days + " days",
    view.breakdown && currentProject && summary.fills && "Longest streak of " + summary.streak + " days, highest volume in " + summary.peakMonth,
    showPoints && currentProject && pointLabel(currentProject),
    current === "all" && report.projects.map(row =>
      [projectNames[row.id], hasVolume(row) && volumeLabel(row.volume), pointLabel(row),
        row.feesPaid !== null && feeLabel(row.feesPaid) + " fees",
        row.favoriteToken].filter(Boolean).join(" ")
    ).join(", "),
    summary.manualTrading
      ? "manual data" : showPoints && (currentProject ? [currentProject] : report.projects).some(row => row.manualPoints !== undefined) && "manual points",
  ]).filter(Boolean).join(", ");

  return <section id="wrapped-preview" className={styles.deck} data-story={view.story}
    aria-label={result ? "Your cards" : "Example cards"}
    onKeyDown={event => {
      if (ids.length < 2 || preview.current?.open || event.altKey || event.metaKey || event.ctrlKey) return;
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        next(event.key === "ArrowLeft" ? -1 : 1);
      }
    }}>
    <div className={styles.stack} data-project={current} style={{ aspectRatio: cardWidth + " / " + height }}
      onTouchStart={event => {
        const finger = event.touches[0];
        touch.current = ids.length > 1 && event.touches.length === 1 ? { x: finger.clientX, y: finger.clientY } : null;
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
          : visible ? <img key={visible.url} src={visible.url} width={cardWidth} height={height} alt={image ? description : ""} />
            : <span className={styles.loader} aria-label="Rendering card" />}
      </div>
    </div>
    <div className={styles.toolbar}>
      {ids.length > 1 && <div className={styles.pager}>
        <button type="button" onClick={() => next(-1)} aria-label="Previous card"><Icon name="previous" /></button>
        <div>
          <span aria-live="polite">{result ? projectNames[current] : "Sample cards"} <b>{index + 1} / {ids.length}</b></span>
          <div className={styles.dots}>{ids.map(id => <button key={id} type="button" aria-label={"Show " + projectNames[id] + " card"}
            aria-pressed={id === current} onClick={() => select(id)} />)}</div>
        </div>
        <button type="button" onClick={() => next(1)} aria-label="Next card"><Icon name="next" /></button>
      </div>}
      <div className={styles.cardTools} role="group" aria-label="Card preview controls">
        {canToggle && <button type="button" aria-pressed={view.breakdown} title="Show detailed statistics in the preview and downloads"
          onClick={() => setView({ ...view, breakdown: !view.breakdown })}><Icon name="grid" size={16} />Breakdown</button>}
        <button type="button" aria-label="9:16 Stories" aria-pressed={!!view.story}
          title={view.story ? "Use the default size (1080 × 2050)" : "Use the Stories size (1080 × 1920)"}
          onClick={() => setView({ ...view, story: !view.story })}>9:16</button>
        <button type="button" aria-label="Enlarge card" title="Enlarge card" disabled={!image}
          onClick={() => preview.current?.showModal()}><Icon name="expand" size={18} /></button>
      </div>
    </div>
    <dialog ref={preview} className={styles.largeCard} aria-label="Card preview" data-lenis-prevent=""
      onClick={() => preview.current?.close()}>
      <button type="button" aria-label="Close preview"><Icon name="close" /></button>
      {image && <img src={image.url} width={cardWidth} height={height} alt={description} />}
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

export default function FarmWrapped() {
  const [result, setResult] = useState<Result | null>(null);
  const [current, select] = useState<CardId>("all");
  const [points, setPoints] = useState<ManualPoints>({});
  const [view, setView] = useState<CardView>({ style: "horizon", breakdown: false });
  const [editing, editTotals] = useState<WrappedProject[] | null>(null);
  const controls = { points, editTotals };
  function applyValues(values: ManualPoints) {
    setPoints(values);
    if (!result) return;
    const report = buildWrappedReport(result.scans, values, result.selected);
    if (!report.projects.length) return changeResult(null);
    const ids = cardIds(report);
    if (!ids.includes(current)) select(ids[0]);
    setResult({ ...result, report });
  }
  function changeResult(next: Result | null) {
    select(next ? cardIds(next.report)[0] : "all");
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
    <Header />
    <main className={styles.main}>
      <div className={styles.controls}>
        <div hidden={!!result}><WalletForm onResult={changeResult} controls={controls} /></div>
        {result && <CardList result={result} current={current} select={pickCard} edit={() => changeResult(null)} controls={controls} view={view} />}
      </div>
      <Deck result={result} current={current} select={select} view={view} setView={setView} />
    </main>
    {editing && <TotalsEditor selected={editing} points={points} report={result?.report}
      apply={applyValues} close={() => editTotals(null)} />}
  </div>;
}
