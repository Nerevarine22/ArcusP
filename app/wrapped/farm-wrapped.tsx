"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import {
  acceptsWallet, buildWrappedReport, entryNames, manualProjects, parseWallets, projectNames,
  supportedWrappedProjects, wrappedProjects, type CardId, type ManualProject,
  type ManualTrading, type VolumeEdits, type WalletScan, type WrappedProject, type WrappedReport,
} from "@/lib/farm-wrapped";
import { cardFilename, cardFormat, cardIds, downloadCards, feeLabel, hasVolume, marketRows, png, pointLabel, projectValue, renderCard, volumeLabel, type CardView } from "./cards";
import { Icon, ProjectIcon } from "./icons";
import { CardMotion, useGifDownload } from "./card-motion";
import { motionSource } from "./gif";
import { mostTradedLabel, posterVolume, tokenRows, volumeHighlight } from "./card-format";
import { volumeAxes } from "./volume-rose";
import { scanWallets } from "./scan";
import { TradingEditor } from "./trading-editor";
import { VolumeEditor } from "./volume-editor";
import { defaultSummaryColor, palette, summaryThemes, type SummaryColor, type SummaryTheme } from "./poster-art";
import { Snowflake, YearMark } from "./marks";
import { useMotion, WinterScene } from "./winter";
import styles from "./wrapped.module.css";

type Result = { report: WrappedReport; scans: WalletScan[]; at: number; selected: WrappedProject[]; volumes?: VolumeEdits };
type EditControls = {
  trading: ManualTrading;
  editTrading: (id: ManualProject) => void;
};

type ViewControls = { view: CardView; setView: (next: CardView) => void };
const summaryColors = Object.keys(summaryThemes) as SummaryColor[];

function Header({ snow, toggleSnow }: { snow: boolean; toggleSnow: () => void }) {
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
      <button type="button" className={styles.snowToggle} aria-pressed={snow} aria-label="Snow"
        title={snow ? "Turn off snow" : "Turn on snow"} onClick={toggleSnow}>
        <Snowflake /> Snow <i aria-hidden="true" />
      </button>
      <button type="button" aria-label="How it works" onClick={() => dialog.current?.showModal()}><Icon name="help" size={17} /> How it works</button>
      <Link href="/" aria-label="All projects"><Icon name="grid" size={16} /> All projects</Link>
    </nav>
    <dialog ref={dialog} className={styles.help} aria-labelledby="wrapped-help" data-lenis-prevent="">
      <button type="button" onClick={() => dialog.current?.close()} aria-label="Close"><Icon name="close" /></button>
      <h2 id="wrapped-help">How it works</h2>
      <h3>Public addresses</h3>
      <p>Enter one address per line. Repeated addresses count once. Each wallet gets one check per compatible project. Each project combines activity from all your wallets on one card.</p>
      <p>Arcus, TxFlow, RISEx, Hyperliquid, Lighter and Lighter RH use EVM addresses. BULK uses Solana addresses. Pacifica accepts both EVM and Solana addresses. Enter each Pacifica subaccount separately.</p>
      <p>The server sends each public address to the selected services that support it. This page keeps results in memory and leaves addresses off every card. No signature is required.</p>
      <h3>Manual entry</h3>
      <p>For Extended, Omni by Variational, Nado and ONDO, enter your 2026 totals without a wallet. Manual entries stay in this tab. You can edit them after generating cards.</p>
      <p>Enter the full volume once or split it by token. Volume and fees count toward the summary. Fills, active days and streaks come from wallet records only.</p>
      {process.env.NODE_ENV === "development" && <p>After a scan, use the pencil beside a project to set its volume or add to it. The change applies to all wallets combined. Fees, token shares and market amounts use the original scan. Reset to scan restores the original volume. A new scan clears these changes.</p>}
      <h3>Trading activity in 2026</h3>
      <p>Volume is the sum of executed size times price in USD. A fill is one execution, so an order can have several fills. Each UTC day with a fill counts once, even across wallets and projects.</p>
      <p>Arcus covers subaccounts 0–9. Pacifica includes perpetual trades only.</p>
      <p>An asterisk next to an exchange means some data may be missing. Hover over it or tap it for details.</p>
      <p>Longest streak counts consecutive active days. Peak month is the month with the highest recorded trading volume.</p>
      <p>Reports with three or more projects include a summary card. Each logo shows the project's trading volume. The outer ring marks the largest volume. If a volume is missing, the chart uses bars and a dash for the missing value. Select Breakdown for full amounts.</p>
      <h3>Hyperliquid markets</h3>
      <p>The summary chart shows separate volumes for native Hyperliquid perpetuals, Entropy IO (io:) and trade.xyz (xyz:). The Hyperliquid card and Breakdown show the combined volume. Each fill counts once. Spot and other deployments are excluded.</p>
      <p>Hyperliquid can limit the available history. A dash means we found no fills for that group in the available records.</p>
      <h3>Lighter and Lighter RH</h3>
      <p>Lighter covers Lighter Core. Lighter RH covers Lighter on Robinhood Chain. Select both to check the same address on each exchange. Each scan covers up to 25,000 perpetual orders across the main account and personal subaccounts.</p>
      <h3>Fees and most traded tokens</h3>
      <p>Fees paid include positive execution fees in USD and USDC before rebates. Funding and other currencies are excluded.</p>
      <p>Most traded is the token with the highest USD volume across the selected wallets. Breakdown shows up to three tokens ranked by volume. Ties are sorted alphabetically. Each share uses the full recorded volume for that project, including other tokens.</p>
      <p>In Breakdown the highlighted percentage shows the leading token's share of volume. On Hyperliquid, a larger market group can take its place.</p>
      <h3>Downloads</h3>
      <p>Download GIF saves a looping animation. Download PNG and Copy image save a still. The ZIP includes a PNG for each card.</p>
      <p>Cards start in 4:3 landscape (1920 × 1440 PNG or 1280 × 960 GIF). Select Portrait for vertical cards. Select it again to return to 4:3.</p>
      <p>Choose a color below the summary card to change its background and chart. Individual cards keep their exchange colors.</p>
      <p>Breakdown adds detailed statistics and full dollar amounts for volumes of $1 million or more. These settings apply to the preview and downloads.</p>
    </dialog>
  </header>;
}

function EntryControls({ controls, disabled, reset }: {
  controls: EditControls; disabled: boolean; reset: () => void;
}) {
  return <div className={styles.manualEntry} role="group" aria-label="Manual entry">
    <div><strong><Icon name="edit" />Manual entry</strong><span>No wallet required</span></div>
    {manualProjects.map(id => {
      const saved = controls.trading[id] !== undefined;
      return <button key={id} type="button" aria-haspopup="dialog" disabled={disabled} data-saved={saved}
        aria-label={(saved ? "Edit " : "Add ") + entryNames[id] + " data"}
        onClick={() => { reset(); controls.editTrading(id); }}>
        <ProjectIcon id={id} />{entryNames[id]}
        <Icon name={saved ? "check" : "plus"} size={16} />
      </button>;
    })}
  </div>;
}

function WalletForm({ onResult, controls }: { onResult: (result: Result) => void; controls: EditControls }) {
  const [input, setInput] = useState("");
  const [selected, setSelected] = useState<WrappedProject[]>([...wrappedProjects]);
  const projects = [...selected, ...manualProjects];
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
    const entered = manualProjects.some(id => controls.trading[id]);
    if (!selected.length && !entered) return setMessage("Select a wallet project or enter manual data.");
    if ((selected.length && invalid.length) || (!wallets.length && !entered)) {
      setMessage(invalid.length
        ? "Address " + invalid[0] + " is invalid. Use a public EVM or Solana address."
        : "Enter a wallet address or manual trading data.");
      field.current?.focus();
      return;
    }
    const skipped = selected.length && wallets.find(wallet => !selected.some(project => acceptsWallet(project, wallet)));
    if (skipped) return setMessage(skipped.startsWith("0x")
      ? "Select an EVM project for the 0x addresses." : "Select BULK or Pacifica for the Solana addresses.");

    setMessage("");
    const request = new AbortController();
    controller.current = request;
    try {
      const scans = wallets.length && selected.length
        ? await scanWallets(wallets, selected, request.signal, (done, total) => setProgress({ done, total })) : [];
      if (request.signal.aborted) return;
      const report = buildWrappedReport(scans, {}, projects, controls.trading);
      if (report.projects.length) {
        onResult({ report, scans, at: Date.now(), selected: projects });
      } else {
        const incomplete = selected.filter(id => scans.some(({ scan }) => scan.project === id && scan.status !== "complete"));
        setMessage(incomplete.length
          ? "No activity found in the available records. Could not fully check " + incomplete.map(id => projectNames[id]).join(", ") + ". Try again."
          : "No activity found. Try another wallet or enter trading data manually.");
      }
    } catch {
      if (!request.signal.aborted) setMessage("Could not load activity. Try again.");
    } finally {
      if (controller.current === request) setProgress(null);
    }
  }

  return <form onSubmit={submit} className={styles.form}>
    <h1>Perp Wrapped <YearMark /></h1>
    <p className={styles.intro}>Create cards with your trading volume, fees and most traded token.</p>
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
      <span id="wrapped-projects"><Icon name="stack" />Wallet projects</span>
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
          title={id === "entropy" ? "Hyperliquid, Entropy IO and trade.xyz perpetuals"
            : id === "lighter" ? "Lighter Core" : id === "lighter-rh" ? "Lighter on Robinhood Chain" : undefined} onClick={() => {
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
    <EntryControls controls={controls} disabled={!!progress} reset={() => setMessage("")} />
    <div id="wrapped-feedback" role="status" className={styles.feedback}>
      {message || (duplicates > 0 && "Repeated addresses count once.")}
    </div>
    <button type="submit" disabled={!!progress} className={styles.primary}>
      {progress ? <><span className={styles.progress} aria-hidden="true" style={{ transform: "scaleX(" + progress.done / progress.total + ")" }} />
        <span role="status">
          {wallets.length} {wallets.length === 1 ? "wallet" : "wallets"} · {progress.done} / {progress.total} {progress.total === 1 ? "check" : "checks"}
        </span></>
        : <>Get my Wrapped <Icon name="arrow" size={21} /></>}
    </button>
    {progress
      ? <button type="button" className={styles.cancel} onClick={() => controller.current?.abort()}>Cancel</button>
      : <p className={styles.privacy}><Icon name="lock" size={15} /> Wallet addresses stay off your cards.</p>}
  </form>;
}

function useCardArchive(report: WrappedReport, at: number, view: CardView) {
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

function showMobilePreview() {
  if (!window.matchMedia("(max-width: 900px)").matches) return;
  const deck = document.getElementById("wrapped-preview");
  if (deck) deck.scrollIntoView({ block: deck.clientHeight > window.innerHeight ? "start" : "center" });
}

function WinterCover() {
  return <div className={styles.cover} aria-hidden="true">
    <div className={styles.coverYear}><YearMark /></div>
    <div className={styles.coverStar} />
  </div>;
}

function CoverageHint({ id, manual }: { id: WrappedProject; manual: boolean }) {
  const [open, setOpen] = useState(false);
  const tip = "coverage-" + id;
  return <span className={styles.coverage}
    onPointerEnter={event => { if (event.pointerType === "mouse") setOpen(true); }}
    onPointerLeave={event => { if (event.pointerType === "mouse") setOpen(false); }}>
    <button type="button" aria-label={projectNames[id] + " data coverage"} aria-describedby={tip}
      onFocus={event => { if (event.currentTarget.matches(":focus-visible")) setOpen(true); }}
      onBlur={() => setOpen(false)}
      onKeyDown={event => { if (event.key === "Escape") setOpen(false); }}
      onClick={event => {
        event.currentTarget.focus({ preventScroll: true });
        setOpen(true);
      }}>*</button>
    <span id={tip} role="tooltip" hidden={!open} className={styles.coverageTip}>
      {manual ? "Fees or token details are missing from this manual entry." : "The exchange API sometimes returns incomplete data."}
    </span>
  </span>;
}

function CardList({ result, current, select, edit, controls, view, applyVolumes }: {
  result: Result; current: CardId; select: (id: CardId) => void; edit: () => void; controls: EditControls; view: CardView;
  applyVolumes: (volumes: VolumeEdits) => void;
}) {
  const { report, scans, at } = result;
  const [editing, setEditing] = useState<WrappedProject | null>(null);
  const summaryValue = hasVolume(report.total) ? volumeLabel(report.total.volume) : "Summary";
  const { busy, message, saveAll, reset } = useCardArchive(report, at, view);
  const cards = cardIds(report);
  const ids: CardId[] = supportedWrappedProjects.filter(id => scans.some(({ scan }) => scan.project === id) || cards.includes(id));
  if (cards.includes("all")) ids.unshift("all");
  return <div className={styles.results}>
    <div>
      <button type="button" className={styles.edit} onClick={edit}><Icon name="back" /> Edit wallets</button>
      <h1>Perp Wrapped <YearMark /></h1>
      <p className={styles.intro} role="status">{cards.length === 1 ? "1 card" : cards.length + " cards"}{report.total.wallets === 0 && " from manual entries"}</p>
      <EntryControls controls={controls} disabled={busy} reset={reset} />
    </div>
    <div className={styles.list}>
      {ids.map(id => {
        const project = report.projects.find(row => row.id === id);
        const scansForId = scans.filter(row => row.scan.project === id);
        const missing = scansForId.some(row => row.scan.status !== "complete");
        const edited = process.env.NODE_ENV === "development" && project?.scannedVolume !== undefined;
        const manualId = !scansForId.length && manualProjects.find(key => key === id && controls.trading[key]);
        return <div className={styles.resultRow} key={id}>
          <div className={styles.resultItem}>
            {id === "all" ? <span className={styles.allIcon}><Icon name="stack" /></span> : <ProjectIcon id={id} />}
            <span className={styles.resultName}>
              <button type="button" aria-pressed={current === id} aria-describedby={"value-" + id}
                disabled={id !== "all" && !project} onClick={() => select(id)}>{projectNames[id]}</button>
              {project?.partial && <CoverageHint id={project.id} manual={!!manualId} />}
            </span>
            <span id={"value-" + id} className={styles.resultValue}>{id === "all" ? summaryValue : project ? projectValue(project) : missing ? "Unavailable" : "No activity"}
              {edited && <strong>Edited</strong>}
              {project && hasVolume(project) && pointLabel(project) && <strong>{pointLabel(project)}</strong>}
            </span>
            {(project || id === "all") && <Icon name="next" size={16} />}
          </div>
          {process.env.NODE_ENV === "development" && id !== "all" && (scansForId.length > 0 || manualId) &&
            <button type="button" className={styles.volumeEdit} data-edited={edited} disabled={busy}
              aria-haspopup="dialog" aria-label={"Edit " + projectNames[id] + " volume"} title="Edit volume"
              onClick={() => {
                reset();
                if (manualId) controls.editTrading(manualId);
                else setEditing(id);
              }}><Icon name="edit" size={16} /></button>}
        </div>;
      })}
    </div>
    {cards.length > 1 && <button type="button" className={styles.primary} disabled={busy} onClick={saveAll}>
      <Icon name="download" />{busy ? "Preparing cards…" : "Download all cards (.zip)"}
    </button>}
    <div role="status" className={styles.feedback}>{message}</div>
    {process.env.NODE_ENV === "development" && editing && <VolumeEditor id={editing} project={report.projects.find(project => project.id === editing)}
      total={report.total.volume} close={() => setEditing(null)}
      apply={value => {
        const volumes = { ...result.volumes };
        if (value === undefined) delete volumes[editing];
        else volumes[editing] = value;
        applyVolumes(volumes);
      }} />}
  </div>;
}

function SummaryColors({ view, setView }: ViewControls) {
  const current = view.summaryColor ?? defaultSummaryColor;
  return <div className={styles.summaryColors} role="radiogroup" aria-label="Summary card color"
    onKeyDown={event => event.stopPropagation()}>
    {summaryColors.map(name => {
      const theme = summaryThemes[name];
      const { stops, lights } = theme;
      const background = "print" in theme
        ? theme.print?.light ? "linear-gradient(135deg, #f1f1ef 49%, #344fa4 50%)" : theme.accent
        : `linear-gradient(135deg, ${stops[0]} 10%, ${lights[1]} 60%, ${lights[2]})`;
      return <label key={name} title={name}>
        <input type="radio" name="summary-color" aria-label={name} checked={name === current}
          onChange={() => setView({ ...view, summaryColor: name })}
          style={{ background }} />
        {name === current && <Icon name="check" size={14} />}
      </label>;
    })}
  </div>;
}

function Deck({ result, current, select, view, setView }: ViewControls & {
  result: Result; current: CardId; select: (id: CardId) => void;
}) {
  const { report, at } = result;
  const format = cardFormat(view);
  const { width, height } = format;
  const landscape = width > height;
  const ids = cardIds(report);
  const index = ids.indexOf(current);
  const [playing, setPlaying] = useMotion();
  const [rendered, setRendered] = useState<{
    blob: Blob; url: string; id: CardId; report: WrappedReport; view: CardView; source: ImageData;
  } | null>(null);
  const image = rendered?.id === current && rendered.report === report && rendered.view === view ? rendered : null;
  // Keep the preceding card visible only when it fits the new preview.
  const visible = rendered?.report === report && cardFormat(rendered.view) === format ? rendered : null;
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
    renderCard(report, current, at, view).then(async card => {
      if (!active) return;
      const source = motionSource(card);
      const blob = await png(card);
      if (!active) return;
      setRendered({ url: URL.createObjectURL(blob), blob, id: current, report, view, source });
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
  const filename = cardFilename(current, at, view);
  const animation = useGifDownload(image?.source, filename.replace(/\.png$/, ".gif"));
  const pngLink = <a href={image?.url} download={filename} aria-disabled={!image}
    onClick={event => event.stopPropagation()}><Icon name="download" />Download PNG</a>;
  const gifButton = <button type="button" className={styles.gifButton}
    onClick={event => { event.stopPropagation(); void animation.save(); }}
    disabled={!image || animation.progress !== null} aria-busy={animation.progress !== null}
    title={image ? "Animated GIF (" + image.source.width + " × " + image.source.height + ")" : undefined}>
    <Icon name="download" />{animation.progress === null ? "Download GIF" : "GIF " + animation.progress + "%"}
  </button>;
  const gifError = animation.failed && <p role="alert" className={styles.feedback}>Could not create the GIF. Try again or download the PNG.</p>;
  const currentProject = report.projects.find(row => row.id === current);
  const summary = currentProject ?? report.total;
  const canToggle = hasVolume(summary);
  const cover = current === "all" && canToggle && !view.breakdown;
  const showPoints = view.breakdown || !canToggle;
  const highlight = view.breakdown && currentProject && volumeHighlight(currentProject);
  const description = (cover ? [
    "All projects",
    posterVolume(summary.volume) + " total trading volume",
    summary.feesPaid === null ? "Total fees unavailable" : feeLabel(summary.feesPaid) + " total fees paid",
    summary.favoriteToken && mostTradedLabel + " " + summary.favoriteToken,
    volumeAxes(report.projects).map(axis => axis.name + " " + (axis.volume === null ? "volume unavailable" : axis.value)).join(", "),
    report.projects.some(row => row.hyperliquidVolumes && row.scannedVolume !== undefined) && "Hyperliquid markets from scan",
  ] : [
    projectNames[current],
    canToggle && (view.breakdown ? volumeLabel(summary.volume) : posterVolume(summary.volume)) + " trading volume",
    summary.scannedVolume !== undefined && (view.breakdown || currentProject?.hyperliquidVolumes)
      && volumeLabel(summary.scannedVolume) + " scanned volume",
    highlight && highlight.value + " " + highlight.label,
    ...marketRows(currentProject).map(row => row.name + " " + (row.value === "—" ? "no data" : row.value)),
    summary.feesPaid !== null && feeLabel(summary.feesPaid) + " fees paid",
    summary.favoriteToken && mostTradedLabel + " " + summary.favoriteToken,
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
  ]).filter(Boolean).join(", ");

  return <section id="wrapped-preview" className={styles.deck} data-landscape={landscape}
    style={{ "--card-width": width, "--card-height": height } as CSSProperties}
    aria-label="Your cards"
    onKeyDown={event => {
      if (ids.length < 2 || preview.current?.open || event.altKey || event.metaKey || event.ctrlKey) return;
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        next(event.key === "ArrowLeft" ? -1 : 1);
      }
    }}>
    <div className={styles.stack} data-project={current} style={{ aspectRatio: width + " / " + height }}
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
      <div className={styles.card} aria-live="polite" aria-busy={!image && !error}>
        {error ? <p role="alert">Could not render this card. Reload the page to try again.</p>
          : visible ? <>
            <img key={visible.url} src={visible.url} width={width} height={height} alt={image ? description : ""} />
            <CardMotion source={visible.source} playing={playing} />
          </>
            : <span className={styles.loader} aria-label="Rendering card" />}
      </div>
    </div>
    <div className={styles.toolbar}>
      {ids.length > 1 && <div className={styles.pager}>
        <button type="button" onClick={() => next(-1)} aria-label="Previous card"><Icon name="previous" /></button>
        <div>
          <span aria-live="polite">{projectNames[current]} <b>{index + 1} / {ids.length}</b></span>
          <div className={styles.dots}>{ids.map(id => <button key={id} type="button" aria-label={"Show " + projectNames[id] + " card"}
            aria-pressed={id === current} onClick={() => select(id)} />)}</div>
        </div>
        <button type="button" onClick={() => next(1)} aria-label="Next card"><Icon name="next" /></button>
      </div>}
      <div className={styles.cardTools} role="group" aria-label="Card preview controls">
        {canToggle && <button type="button" aria-pressed={view.breakdown} title="Show detailed statistics in the preview and downloads"
          onClick={() => setView({ ...view, breakdown: !view.breakdown })}><Icon name="grid" size={16} />Breakdown</button>}
        <button type="button" aria-label="Portrait cards" aria-pressed={!landscape}
          title={landscape ? "Use portrait for all cards (1080 × 2050)" : "Use 4:3 for all cards (1920 × 1440)"}
          onClick={() => setView({ ...view, landscape: !landscape })}>Portrait</button>
        <button type="button" aria-label="Enlarge card" title="Enlarge card" disabled={!image}
          onClick={() => preview.current?.showModal()}><Icon name="expand" size={18} /></button>
      </div>
    </div>
    <dialog ref={preview} className={styles.largeCard} aria-label="Card preview" data-lenis-prevent=""
      onClick={() => preview.current?.close()}>
      <button type="button" aria-label="Close preview"><Icon name="close" /></button>
      {image && <div className={styles.enlarged}>
        <img src={image.url} width={width} height={height} alt={description} />
        <CardMotion source={image.source} playing={playing} />
      </div>}
      <div className={styles.actions}>{gifButton}{pngLink}{gifError}</div>
    </dialog>
    <div className={styles.actions}>
      <div className={styles.appearance}>
        {current === "all" && <SummaryColors view={view} setView={setView} />}
        <button type="button" aria-label={playing ? "Pause animation" : "Play animation"}
          title={playing ? "Pause animation" : "Play animation"} onClick={() => setPlaying(value => !value)}>
          <Icon name={playing ? "pause" : "play"} />
        </button>
      </div>
      {gifButton}
      {pngLink}
      <button type="button" disabled={!image} onClick={copy} className={styles.copyImage}
        aria-label={copyState || "Copy image"} title={copyState || "Copy image"}>
        <Icon name={copyState === "Copied" ? "check" : "copy"} /><span>{copyState || "Copy image"}</span>
      </button>
      {gifError}
    </div>
  </section>;
}

export default function PerpWrapped() {
  const [result, setResult] = useState<Result | null>(null);
  const [current, select] = useState<CardId>("all");
  const [snow, setSnow] = useMotion();
  const [trading, setTrading] = useState<ManualTrading>({});
  const [manual, editTrading] = useState<ManualProject | null>(null);
  const [view, setView] = useState<CardView>({ style: "horizon", breakdown: false });
  const controls = { trading, editTrading };
  const hasResult = !!result;
  useEffect(() => {
    if (hasResult) showMobilePreview();
  }, [hasResult]);

  function updateReport(entries: ManualTrading, volumes: VolumeEdits = {}) {
    if (!result) return;
    const report = buildWrappedReport(result.scans, {}, result.selected, entries, {}, volumes);
    if (!report.projects.length) return changeResult(null);
    const ids = cardIds(report);
    if (!ids.includes(current)) select(ids[0]);
    setResult({ ...result, report, volumes });
  }
  function applyTrading(entries: ManualTrading) {
    setTrading(entries);
    updateReport(entries, result?.volumes);
  }
  function changeResult(next: Result | null) {
    select(next ? cardIds(next.report)[0] : "all");
    setResult(next);
    if (!next) window.scrollTo({ top: 0 });
  }
  function pickCard(id: CardId) {
    select(id);
    showMobilePreview();
  }
  const selectedTheme: SummaryTheme | null = result && current === "all"
    ? summaryThemes[view.summaryColor ?? defaultSummaryColor] : null;
  const { accent, base, glow } = selectedTheme && !selectedTheme.print?.light ? selectedTheme : palette[current];
  const theme = { "--accent": accent, "--night": base, "--glow": selectedTheme?.print ? glow + "50" : glow } as CSSProperties;
  return <div className={styles.page} style={theme}>
    <WinterScene snow={snow} />
    <Header snow={snow} toggleSnow={() => setSnow(value => !value)} />
    <main className={styles.main}>
      <div className={styles.controls}>
        <div hidden={!!result}><WalletForm onResult={changeResult} controls={controls} /></div>
        {result && <CardList result={result} current={current} select={pickCard} edit={() => changeResult(null)}
          controls={controls} view={view} applyVolumes={volumes => updateReport(trading, volumes)} />}
      </div>
      {result ? <Deck result={result} current={current} select={select} view={view} setView={setView} /> : <WinterCover />}
    </main>
    {manual && <TradingEditor id={manual} trading={trading} apply={applyTrading} close={() => editTrading(null)} />}
  </div>;
}
