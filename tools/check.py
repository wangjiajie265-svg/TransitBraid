"""Verify grid signatures independently with integer modular arithmetic."""

import argparse
import json
from collections import Counter
from decimal import Decimal
from pathlib import Path

import numpy as np


def ticks(day):
    z = Decimal(str(day)) * 900000
    if z != int(z) or abs(z) > 45000000000:
        raise ValueError("time outside supported grid")
    return int(z)


def enumerate_grid(d, cuda=False):
    err = d["uncertain"]
    if not 0 <= err <= 60 or not 1 <= d["n0"] <= d["n1"] <= 96 or len(d["slots"]) > 14:
        raise ValueError("grid out of range")
    if cuda:
        import torch

        def values():
            return torch.arange(-err, err + 1, dtype=torch.int64, device="cuda")
    else:

        def values():
            return np.arange(-err, err + 1, dtype=np.int64)

    a = ticks(d["a"]) + 625 * values()[:, None]
    b = ticks(d["b"]) + 625 * values()[None, :]
    span = b - a
    result = Counter()
    for n in range(d["n0"], d["n1"] + 1):
        mask = span * 0
        for i, window in enumerate(d["slots"]):
            start = ticks(window["center"]) - 625 * window["half"]
            width = 1250 * window["half"]
            # Earliest nonnegative distance to a transit after the left edge,
            # in time units scaled by the number of elapsed orbits.
            wait = ((a - start) * n) % span
            mask += (wait <= n * width) * (1 << i)
        if cuda:
            mask = mask.cpu().numpy()
        for value, num in enumerate(np.bincount(mask.ravel())):
            if num:
                result[n, value] = int(num)
    return result


def subset(rows, i, yes):
    return {k: v for k, v in rows.items() if bool(k[1] & (1 << i)) == yes}


def check_tree(node, rows, first, depth, m):
    mass = sum(rows.values())
    count = len({k[0] for k in rows})
    assert mass and node["mass"] == mass and node["size"] == count
    i = node["slot"]
    if i == -1:
        expected = count, count * mass, 0
    else:
        assert first <= i < m and depth > 0
        yes = check_tree(node["yes"], subset(rows, i, True), i + 1, depth - 1, m)
        no = check_tree(node["no"], subset(rows, i, False), i + 1, depth - 1, m)
        expected = max(yes[0], no[0]), yes[1] + no[1], yes[2] + no[2] + mass
    assert expected == (node["worst"], node["score"], node["used"])
    return expected


def verify(report, cuda=False):
    d = report["data"]
    rows = enumerate_grid(d, cuda)
    full = sum(rows.values())
    first = 0
    for item in report["history"]:
        slot = item["slot"]
        assert first <= slot < len(d["slots"])
        first = slot + 1
        if item["result"] != "lost":
            rows = subset(rows, slot, item["result"] == "yes")
    assert len(rows) == len(report["groups"])
    assert rows == {(r["n"], r["mask"]): r["mass"] for r in report["groups"]}
    depth = report["budget"] - len(report["history"])
    check_tree(report["adaptive"], rows, first, depth, len(d["slots"]))
    fixed = report["fixed"]
    keys = fixed["slots"]
    assert keys == sorted(set(keys)) and len(keys) <= depth
    assert all(first <= key < len(d["slots"]) for key in keys)
    mask = sum(1 << key for key in keys)
    partitions = {}
    for n, bits in rows:
        partitions.setdefault(bits & mask, set()).add(n)
    assert max(map(len, partitions.values())) == fixed["worst"]
    assert (
        sum(num * len(partitions[bits & mask]) for (_, bits), num in rows.items())
        == fixed["score"]
    )
    print(
        "Verified",
        full,
        "grid points,",
        sum(rows.values()),
        "still consistent. Adaptive and fixed worst cases",
        report["adaptive"]["worst"],
        fixed["worst"],
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("path", type=Path)
    parser.add_argument("--cuda", action="store_true")
    args = parser.parse_args()
    if args.cuda:
        import torch

        print(torch.cuda.get_device_name())
    verify(json.loads(args.path.read_text(encoding="utf8")), args.cuda)
