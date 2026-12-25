# /// script
# requires-python = ">=3.10"
# dependencies = ["pyarrow>=18", "fsspec", "aiohttp"]
# ///
"""Run with uv run scripts/lighter-rh-history.py to refresh the 2026 RH index.

The live order feed only exposes recent trades for busy accounts. Read selected
columns of the public AWS partitions once, outside the request path. Cache only
daily aggregates by public account index, never wallet addresses or raw fills.
"""
import datetime as dt
import json
import struct
import time
import zlib
from collections import Counter, defaultdict
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.request import urlopen

import fsspec
import pyarrow as pa
import pyarrow.compute as pc
import pyarrow.parquet as pq

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / "artifacts" / "rh-history"
BASE = "https://aws-public-blockchain.s3.amazonaws.com/"
PREFIX = "v1.1/lighter/robinhood/mainnet/trades/date=2026-"
FIRST = dt.date(2026, 1, 1)
fs = fsspec.filesystem("http", timeout=45)


def aggregate(key, date):
    with fs.open(BASE + key, block_size=32768) as source:
        file = pq.ParquetFile(source)
        columns = ["ask_account_id", "bid_account_id", "usdc_amount", "market_id",
                   "is_maker_ask", "maker_fee", "taker_fee", "integrator_maker_fee",
                   "integrator_taker_fee", "public_market_index", "timestamp"]
        table = file.read(columns=columns)
    start = (date - dt.date(1970, 1, 1)).days * 86400000
    low, high = pc.min_max(table["timestamp"]).as_py().values()
    if low < start or high >= start + 86400000:
        raise ValueError(f"Unexpected timestamp in {key}: {low}, {high}")

    def field(name):
        return pc.fill_null(table[name].cast(pa.int64()), 0) if name in table.column_names else 0

    # Older partitions predate public_market_index. Keep unmapped markets
    # separate so a missing symbol never turns a spot trade into a perp.
    market = table["market_id"]
    if "public_market_index" in table.column_names:
        market = pc.coalesce(table["public_market_index"], market)
    volume = table["usdc_amount"].cast(pa.int64())

    def cost(role):
        rate = pc.add(pc.max_element_wise(field(role + "_fee"), 0),
                      pc.max_element_wise(field("integrator_" + role + "_fee"), 0))
        return pc.multiply_checked(volume, rate)

    maker, taker = cost("maker"), cost("taker")

    def side(name, ask, bid):
        fee = pc.if_else(table["is_maker_ask"], ask, bid)
        return pa.table({"account": table[name + "_account_id"], "market": market,
                         "volume": volume, "fee": fee})

    legs = pa.concat_tables([side("ask", maker, taker), side("bid", taker, maker)])
    return legs.group_by(["account", "market"]).aggregate(
        [("volume", "sum"), ("fee", "sum"), ("volume", "count")])


def download(key):
    date = dt.date.fromisoformat(key.split("=")[1].split("/")[0])
    target = CACHE / f"{date}.parquet"
    if not target.exists():
        for attempt in range(4):
            try:
                totals = aggregate(key, date)
                pq.write_table(totals, target.with_suffix(".tmp"))
                target.with_suffix(".tmp").replace(target)
                print(date, totals.num_rows, flush=True)
                break
            except Exception as exc:
                print(date, str(exc)[:160], flush=True)
                if attempt == 3:
                    raise
                time.sleep(2 ** attempt)
    return target


def partitions():
    with urlopen(BASE + "?list-type=2&prefix=" + PREFIX, timeout=30) as res:
        items = ET.fromstring(res.read()).findall(".//{*}Key")
    return [item.text for item in items if item.text.endswith("/trades.parquet")]


def write_index(files):
    with urlopen("https://api.rh.lighter.xyz/api/v1/orderBookDetails", timeout=30) as res:
        books = json.load(res)
    symbols = {b["market_id"]: b["symbol"].removesuffix("_DELISTED")
               for b in books["order_book_details"] if b["market_type"] == "perp"}
    spot = {b["market_id"] for b in books["spot_order_book_details"]}
    counts = Counter()
    for path in files:
        rows = pq.read_table(path, columns=["account", "volume_count"])
        by_account = rows.group_by("account").aggregate([("volume_count", "sum")])
        counts.update(dict(zip(by_account["account"].to_pylist(), by_account["volume_count_sum"].to_pylist())))
    # Small accounts fit in the recent order feed. Include spot in the threshold
    # because it can displace perp orders, but never in Wrapped statistics.
    busy = pa.array([i for i, count in counts.items() if count >= 2000], type=pa.int64())
    days = defaultdict(list)
    fees = Counter()
    tokens = defaultdict(Counter)
    previous = None
    for path in sorted(files):
        day = (dt.date.fromisoformat(path.stem) - FIRST).days
        if previous is not None and day != previous + 1:
            raise ValueError(f"Gap in RH partitions before {path.stem}")
        previous = day
        table = pq.read_table(path)
        unknown = set(table["market"].unique().to_pylist()) - symbols.keys() - spot
        if unknown:
            raise ValueError(f"Unmapped RH market in {path.stem}: {unknown}")
        table = table.filter(pc.is_in(table["account"], value_set=busy))
        totals, fills = Counter(), Counter()
        for account, market, volume, fee, count in zip(*(c.to_pylist() for c in table.columns)):
            if market in spot:
                continue
            totals[account] += volume
            fills[account] += count
            fees[account] += fee
            tokens[account][symbols[market]] += volume
        for account, volume in totals.items():
            days[account].append([day, str(volume), fills[account]])

    # Small directory followed by independently compressed records. The server
    # can read one account without inflating the whole dataset. Volume is in
    # millionths of a dollar and positive fees in trillionths.
    offsets = {}
    blob = bytearray()
    for account in sorted(days):
        markets = {k: str(v) for k, v in sorted(tokens[account].items())}
        raw = json.dumps([days[account], str(fees[account]), markets], separators=(",", ":"))
        packed = zlib.compress(raw.encode(), level=9)
        offsets[account] = [len(blob), len(packed)]
        blob.extend(packed)
    directory = json.dumps([previous + 1, offsets], separators=(",", ":")).encode()
    output = ROOT / "data" / "lighter-rh-2026.bin"
    output.write_bytes(struct.pack("<I", len(directory)) + directory + blob)
    print(f"{len(offsets)} accounts through {max(files).stem}, {output.stat().st_size} bytes")


if __name__ == "__main__":
    CACHE.mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(max_workers=4) as pool:
        files = list(pool.map(download, reversed(partitions())))
    write_index(files)
