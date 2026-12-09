# Recovered AutoTrace and Potrace SVGs

These 11 original SVGs survived in the 30 November 2026 smoke-run cache on the retired
benchmark operator VM. No files were regenerated. Their byte counts, anchor counts and
recorded color, structure, edge and leak scores match the published public benchmark rows.

| Engine | Recovered files |
|---|---|
| AutoTrace | [5 SVGs](svg/autotrace/) |
| AutoTrace, 16 colors | [5 SVGs](svg/autotrace-16/) |
| Potrace | [1 SVG](svg/potrace/) |

This is a partial recovery. The remaining standard and large-run SVGs have not been
recovered. The original full-run records say their Raft VMs were destroyed after collection.

`run.json` is the original smoke-run metadata. `results.csv` contains the 11 matching
smoke-run rows, including their original timings. `outputs.json` records per-file SHA-256
hashes. The full public benchmark scores remain in [the published CSV](../public/results.csv).
Source artwork licenses and attribution apply; see [the credits](../../sets/public/NOTICE.md).
