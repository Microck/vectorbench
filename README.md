# Vectorizer benchmark

A benchmark for image-to-SVG vectorizers that anyone can rerun. It traces a set of openly
licensed images with each engine at its default settings, draws every SVG in a pinned headless
Chromium, and scores it against the source.

Latest frozen public-set results: [results/public/results.md](results/public/results.md), with
every row in [results.csv](results/public/results.csv) and side-by-side crops in
[viewer.html](results/public/viewer.html) (open it from a checkout). Those December 2026 runs were
measured on the legacy 101-image public set (commit `64e8858`) before public `lowq` and `small`
images were retired in favor of the [hidden downscaled benchmark](#hidden-downscaled-benchmark-and-pr-scoring).

Images of 1,024 to 4,096 px are a second tier with its own sets and results:
[results/public-large/results.md](results/public-large/results.md). See
[Large tier](#large-tier).

The 9 December 2026 additions compare Rustorizer, Vectorizer.com and Vectorizely on the same
101 public and 42 public large images. Their dated reports are in
[results/additional-public/](results/additional-public/results.md) and
[results/additional-public-large/](results/additional-public-large/results.md).
They do not replace the earlier engine runs or include hidden images.

## Download the SVG outputs

The original SVG exports from the 9 December 2026 runs are committed here:

| Public set | Rustorizer | Vectorizer.com | Vectorizely |
|---|---|---|---|
| Standard | [101 SVGs](results/additional-public/svg/rustorizer/) | [101 SVGs](results/additional-public/svg/vectorizer-com/) | [101 SVGs](results/additional-public/svg/vectorizely/) |
| Large | [36 SVGs](results/additional-public-large/svg/rustorizer/) | [36 SVGs](results/additional-public-large/svg/vectorizer-com/) | [42 SVGs](results/additional-public-large/svg/vectorizely/) |

Each filename matches the image ID in the adjacent `results.csv`. These are the exact
417 saved outputs, checked against the CSV byte counts and the hosted capture hashes.
Failed attempts have no SVG; their rows remain in the reports.

A [partial recovery of the original AutoTrace and Potrace outputs](results/recovered-public/)
contains five AutoTrace SVGs, five AutoTrace 16-color SVGs and one Potrace SVG, verified
against the published public scores. The remaining earlier 0.1.7-era run caches have not
been recovered. The separate 0.2.0 website preview captures are linked below. Hidden-set
SVGs are not published.

The SVGs are traces of the public source artwork and retain its license and attribution
requirements. See the [standard set credits](sets/public/NOTICE.md) and
[large set credits](sets/public-large/NOTICE.md), with per-image sources in their manifests.
Logos remain trademarks of their owners.

### Saved website preview run

The SVGs used to render the previews in [OpenVector PR #66](https://github.com/Microck/openvector/pull/66)
are also preserved, with the original run metadata, CSVs and per-file SHA-256 hashes:

| Engine | Standard | Large |
|---|---|---|
| OpenVector 0.2.0 | [101 SVGs](results/viewer-public/svg/openvector/) | [42 SVGs](results/viewer-public-large/svg/openvector/) |
| VTracer | [101 SVGs](results/viewer-public/svg/vtracer/) | [42 SVGs](results/viewer-public-large/svg/vtracer/) |
| ImageTracer.js | [101 SVGs](results/viewer-public/svg/imagetracer/) | [42 SVGs](results/viewer-public-large/svg/imagetracer/) |

These 429 files were recovered from the original Capy workspace, without rerunning the engines.
They belong to the website preview run and do not replace the earlier frozen score tables.
ImageTracer.js's 103 MB `line-cranach-fall.svg` is preserved too; it remains a failure in its CSV
because it exceeded the benchmark's 100 MB limit. All files remain below GitHub's 100 MiB limit.

The source-artwork licenses and credits linked above apply to these SVGs as well.

## Conflict of interest

OpenVector's authors maintain this benchmark, and OpenVector is one of the engines it ranks.
Treat it accordingly. What is here to keep it honest:

- Every public image, script and number is in the repository, and one command traces and
  scores it all again, so each row can be checked.
- The engines run at their defaults. OpenVector gets no option the others do not get.
- Part of the image set is hidden (see [Hidden set](#hidden-set)). **OpenVector's own tuning
  must never use the hidden set**: no reading its images, no per-image scores, no picking
  between builds by its result.
- The results page lists where OpenVector loses, not only where it wins.

OpenVector was not tuned on these images before the first run. From now on the public set is
visible to its developers, so over time treat public-set gains with more suspicion than
hidden-set ones.

## Run it

Needs Node 24, and OpenVector, Potrace and AutoTrace on the `PATH` for those three engines
(`npm install -g openvector`, or set `OPENVECTOR_BIN` to a build of
[OpenVector](https://github.com/Microck/openvector)). An engine that is not installed is
skipped and named in the report.

```bash
npm ci
npx playwright install chromium
npm run bench
```

`npm run bench` traces the public set with every installed engine, scores the SVGs and rewrites
`results/public/`: `results.md`, `results.csv`, `viewer.html` with its `tiles/`, and `run.json`.
The traced SVGs go to `svg/<engine>/` and are reused on the next run while the image, the engine
version and its settings are unchanged (`--fresh` traces everything again).
Public-run SVGs should be committed with their reports. The preserved December 2026 outputs
linked above are committed; the earlier public-set cache, about 375 MB, is not included.

```bash
node bench.mjs --only 'photo-'                 # images whose id matches
node bench.mjs --engines openvector,vtracer    # some engines
node bench.mjs --set sets/public-large         # the large tier, into results/public-large/
node bench.mjs --set /path/to/inputs --references /path/to/references --aggregate-only --out /path/to/results
node bench.mjs --trace-only --set /path/to/inputs --out /path/to/svgs
node bench.mjs --score-only --aggregate-only --set /path/to/inputs --references /path/to/references --svg-dir /path/to/svgs --out /path/to/results
node bench.mjs --timeout 120                   # seconds one engine may spend on one image (300)
npm test                                       # metric math, downscaling, hidden scoring, reports, and timeouts
```

Versions are pinned: Playwright and the Chromium build it downloads, VTracer and ImageTracer.js
by `package-lock.json`; `run.json` and the top of `results.md` record the Node, Playwright,
Chromium and engine versions each run used. The committed run used Potrace 1.16 and AutoTrace
release 0.31.10, which reports itself as version 0.40.0. Another Chromium build can move the last
digits, because its rasterizer does the anti-aliasing.

## Images

The public standard set holds 78 clean high-quality images in six categories. Public `lowq` copies
(whose clean parents were visible beside them) and self-scored `small` icons (16 to 48 px, where
tracing jagged pixel blocks scored artificially well at 1x) were retired from `sets/public/`. Low-quality
evaluation now runs as downscaled inputs scored against hidden high-resolution references (see
[Hidden downscaled benchmark and PR scoring](#hidden-downscaled-benchmark-and-pr-scoring)). Each
public image records its source URL, author, license, processing steps and SHA-256 in `manifest.json`.

| Category | Public | Legacy hidden | What is in it |
|---|---:|---:|---|
| Flat logos and marks | 14 | 6 | Simple Icons, Devicon, national flags |
| Line art and engravings | 15 | 6 | Engravings, woodcuts and etchings from the Art Institute of Chicago, patent drawings, Lucide and Fluent line icons |
| Flat illustration | 12 | 5 | Twemoji, Fluent Emoji flat, Openclipart cartoons |
| Gradients and shaded icons | 13 | 6 | Fluent Emoji color, Tango icons, shaded Openclipart art |
| Photos | 13 | 6 | CC0 photographs from Wikimedia Commons |
| Transparent-background art | 11 | 5 | Fluent Emoji 3D, molecule renders, emoji on a clear background |
| **Total** | **78** | **34** | Plus 10 legacy hidden `lowq`/`small` entries in `sets/hidden.sha256` |

Licenses are CC0, public domain, CC BY 4.0, MIT and ISC only. Share-alike, non-commercial and
no-derivatives sources are left out, because the sets hold resized and recompressed copies.
Logos and flags are free artwork but stay trademarks or insignia of their owners. The public
set is 5.4 MB. Photographs and scans are scaled down to 512 px on the long side, and SVG sources
are drawn at 200 to 384 px; the manifest says which.

No image is shared with Vectorizely's benchmark or with the sets OpenVector was tuned on
before: the SHA-256 of every file was checked against those folders when the set was built.

### Large tier

The sets above stop at 512 px, and most of their images are much smaller. People upload logos,
scans and illustrations at 1,000 to 4,096 px, and on a 48 px icon a trace time is mostly
start-up cost. So there is a second tier: 101 images with a long side of 1,024 to 4,096 px, in
three groups. No two groups share a file, a download URL or a source page, and none shares one
with the sets above.

| Category | Public | Hidden | Development | What is in it |
|---|---:|---:|---:|---|
| Flat logos and marks | 6 | 4 | 4 | Company wordmarks and United States seals, drawn from SVG |
| Flat illustration | 6 | 4 | 5 | Openclipart drawings, drawn from SVG |
| Line art and engravings | 6 | 4 | 4 | Scanned engravings, woodcuts and patent drawings |
| UI screenshots and diagrams | 6 | 4 | 5 | Screenshots of open-source software, charts, flow diagrams |
| Posters with text | 6 | 4 | 5 | WPA and NASA posters |
| Photos | 6 | 4 | 4 | Photographs, and scans of paintings and early prints |
| Transparent-background art | 6 | 4 | 4 | PNGs with a real alpha channel: mission patches, cut-out objects, logos |
| **Total** | **42** | **28** | **31** | |

- **Public large**, [`sets/public-large/`](sets/public-large/): committed, 30 MB, run with
  `node bench.mjs --set sets/public-large`.
- **Hidden large**: kept by the maintainers under the rules of the [hidden set](#hidden-set).
  [`sets/hidden-large.sha256`](sets/hidden-large.sha256) lists its hashes.
- **Development large**: kept outside the repository, with its own manifest. OpenVector's
  developers tune on it at these sizes, which is why it shares nothing with the other two.
  They can see the public large set as well; the hidden one is the check.

The images come from Wikimedia Commons and the Art Institute of Chicago: 62 public domain,
36 CC0, two CC BY 4.0 and one Apache 2.0 screenshot.
[`sets/public-large/NOTICE.md`](sets/public-large/NOTICE.md) credits the authors who must be
credited and lists the logos and insignia that stay trademarks of their owners. No file is over
4 MB, and the PNGs drawn here are recompressed without loss with OptiPNG.

Scans, photos, posters and screenshots are raster files, scaled down where needed and never up.
Logos and flat illustrations are drawn from SVG files at 1,024 to 4,096 px. Such a render has
exact edges and flat fills, which an uploaded PNG or JPEG of the same logo rarely has. So every
image has a source kind (`source_kind` in the CSV), and wherever a table mixes the two kinds the
results also give each kind its own table. A number for "large images" is never an average of
clean logo renders and photos with nothing to tell them apart.

The 101 were picked before any engine ran on them. Four candidates that shared a source file
with the first tier were dropped, then a seeded shuffle within each category
(`node tools/sets.mjs split`, seeds 20261201 and 20261202) dealt the rest into the groups:
30% to development, then 43% of what was left to hidden.

### Hidden set

About 30% of each category, picked with a seeded shuffle, is kept out of the repository.
[`sets/hidden.sha256`](sets/hidden.sha256) lists the SHA-256 of every hidden file. Each run
records a set digest (the SHA-256 of that sorted list), so a hidden-set result can show which
set it was measured on without showing the images.

- The maintainers keep the hidden images and their manifest. They are not published, and
  neither are per-image hidden results, since those would describe the images.
- Hidden-set runs report aggregate tables only.
- The hidden set is for checking that public-set results carry over. It is never an input to
  OpenVector development.
- If hidden images leak, or have been looked at for tuning, the set is retired and replaced,
  and the change to `hidden.sha256` shows in the history.

To run it, point the harness at the folder:
`node bench.mjs --set /path/to/openvector-benchmark-hidden --out /path/outside/the/repo`, then
`node tools/sets.mjs verify /path/to/openvector-benchmark-hidden sets/hidden.sha256` to confirm
it is the committed set.

The large tier's hidden set works the same way, with
[`sets/hidden-large.sha256`](sets/hidden-large.sha256) as its list.

### Hidden downscaled benchmark and PR scoring

Scoring a tiny raster against itself at 1x rewards copying pixel staircases: a trivial one-`<rect>`-per-pixel
trace scores 0.0000 ΔE00 and 1.0000 SSIM and Edge F1. Upscaling a tiny raster before scoring blurs the
reference instead.

Vectorbench solves this in the opposite direction:

1. Start from crisp high-resolution originals kept strictly outside the public repository (prefer
   piecewise-smooth artwork such as logos, icons, illustrations, clean line icons, and posters at 2x
   to 4x scale; avoid heavy downscaling on high-frequency photographs or dense woodcuts where texture
   is lost past recovery).
2. Build a split hidden bundle with exact integer-factor premultiplied-alpha box downscaling (zero
   half-pixel phase shift, zero ringing halos, exact `refW = inputW * scale` aspect alignment):

```bash
node tools/sets.mjs build-hidden /path/to/private-highres /path/to/hidden-repo/hidden-downscaled \
  --scale 4 --hash-file sets/hidden-downscaled.sha256
# Optional JPEG compression on top of downscaling: add --jpeg-quality 60
node tools/sets.mjs verify-hidden /path/to/hidden-repo/hidden-downscaled \
  sets/hidden-downscaled.sha256 --disjoint sets/public,sets/public-large
```

This writes two isolated folders:

- `inputs/`: only the downscaled inputs and a stripped `manifest.json` with zero reference paths or hashes.
- `references/`: only the crisp high-resolution PNG originals and `references.json`.

#### Automated PR scoring (`.github/workflows/score-hidden.yml`)

Contributors submit a pull request modifying an engine adapter in `engines/<id>.mjs` or adding a
pinned package manifest in `submissions/<id>.json` (`{ "engine": "openvector", "npm": "openvector@0.2.0" }`).
Hidden scoring never runs automatically on untrusted PRs:

- **Approval gates and serialization.** A maintainer applies the `score-hidden` label (or triggers
  `workflow_dispatch`) and approves the `hidden-benchmark` GitHub Environment gate. Jobs serialize per
  PR and set (`cancel-in-progress: false`), and the workflow pins the exact commit SHA from the label
  event and aborts if the PR head moved.
- **Pre-mount metadata probe and offline tracing.** `Dockerfile.sandbox` builds from the PR checkout
  before any secrets or hidden images exist on the runner, provisioning `vtracer`, `imagetracer`,
  pinned `potrace=1.16-2`, pinned `openvector@0.3.1`, and any exact-semver npm CLI declared in
  `submissions/*.json` (`autotrace` and `rustorizer` have no Linux apt/npm binary package and require
  a local run or custom image). First, `--probe-only` captures `engines.json` in an offline container
  with no `/inputs` mount so candidate code cannot smuggle hidden inputs through engine name, version,
  or settings fields. Next, `--trace-only` runs with `--network=none --read-only --cap-drop=ALL`
  mounting only `inputs/` read-only (never `references/`), with stdout and stderr discarded.
- **Trusted aggregate-only scoring.** `bench.mjs` checked out from `main` runs `--score-only --aggregate-only`
  using only the pre-mount `engines.json`, reading only regular files (rejecting FIFOs and symlinks),
  rasterizing every SVG at full high-resolution reference size in Chromium with strict CSP
  (`default-src 'none'; style-src 'unsafe-inline'`) and non-loopback requests aborted, behind a
  fixed-code error boundary that never prints untrusted identifiers to public logs.
- **Anti-probing and cleanup.** Only aggregate Markdown tables are posted to the PR (no CSV, viewer,
  tiles, image IDs, or per-image loss rows). The budget counter authenticates comments from
  `github-actions[bot]` using a single leading canonical marker, capping each PR at 3 hidden runs per
  set with no duplicate SHA rescoring without maintainer override, and all hidden files and SVGs are
  deleted before exit.

Maintainer setup for the workflow:

1. Create a private repository holding the generated `hidden-downscaled/` bundle (`inputs/` + `references/`).
2. Commit the generated `sets/hidden-downscaled.sha256` hash file to `main`.
3. Create a GitHub Environment named `hidden-benchmark` with required reviewers, and add repository/environment
   secrets `HIDDEN_SET_REPO` (`owner/private-repo`) and `HIDDEN_SET_TOKEN` (read-only token for that private repo).

## Method

1. **Same pixels in.** Each engine gets the image file, or its decoded RGBA pixels for the
   engines that run in-process. AutoTrace and Potrace cannot read transparency, so they get the
   image flattened onto white.
2. **One renderer, reference resolution.** Every SVG is drawn by the same pinned headless Chromium
   at its reference pixel size: the source's own size on clean high-quality sets, or the crisp
   high-res original's size on downscaled sets. References are never upscaled from low-res bitmaps.
3. **Two backgrounds.** Each metric is computed with reference and SVG flattened onto white and
   again onto black. The headline number is the mean of the two. A white rectangle behind
   transparent art costs nothing on white and a lot on black, so it shows up.
4. **Clean high-res references for degraded inputs.** Downscaled and recompressed inputs are scored
   against their clean full-resolution originals, not against their own pixels or compression blocks.
   An engine that reproduces pixel staircases or JPEG ringing loses points; one that recovers clean
   curves and flat shapes gains them.
5. **Failures count.** If an engine crashes, times out, embeds a bitmap, script, `foreignObject`,
   or external URL, or writes an SVG that Chromium cannot parse, cannot draw within 120 s, or that
   is over 100 MB, the image is scored as an empty SVG.
   Dropping the row would reward failing on hard inputs.
6. **A time limit that holds.** Each trace runs in a worker process. One still running after
   300 s (`--timeout` changes it) is killed, with any command it started, and recorded as
   `timed out`: a failure like the others, never a skipped image.
7. **Per size.** Every metric is reported for all images and again per size bucket, by the
   longest side of the source: up to 256 px, 257 to 1,023 px, and 1,024 px or more. Where a
   bucket mixes images drawn from SVG with raster originals, each kind has its own table too.

### Time

`results.csv` has the wall-clock seconds of every trace. `results.md` has the p50, p90 and
maximum per engine and size bucket, with the ratio to OpenVector's p50 beside the seconds it
was computed from. A ratio alone hides whether it compares 20 ms with 60 ms or 20 s with 60 s.

The clock covers the engine's work only. Decoding the image, and converting it to PNM for
Potrace and AutoTrace, are not timed. For a command-line engine the time includes starting its
process and reading the file. A trace stopped at the limit counts as the limit, so a figure at
the limit is a floor.

Times are reported, not ranked. The engines run in different runtimes (native, WebAssembly,
JavaScript). The committed runs also come from a small virtual machine on a shared host, named
at the top of each `results.md`, so a busy neighbor can move them; rerun on a quiet machine
before quoting a time.

### Memory

A 4,096 px square image is 16.8 million pixels, 67 MB as RGBA, and the harness holds the source,
one rendered SVG and their flattened copies at once. It keeps RGB bytes, a luma plane and an
edge mask per background and computes Lab only where two pixels differ, instead of storing
three float planes per image. The viewer crop is found with a summed-area table.
On the committed large run the harness process peaked at 2.1 GB, on the largest image
(4,096 x 3,171 px), and Chromium at 4.3 GB, on scanned engravings whose traces came to 85 to
92 MB of SVG. Chromium's memory follows the size of the SVG, not of the image, and it frees a
large one late. That is why an SVG over 100 MB is not drawn, and why every image is scored in a
new browser. A machine with 8 GB runs the large tier. The engines' own memory comes on top and
was not measured.

## Metrics

All of the math is in [`lib/metrics.mjs`](lib/metrics.mjs) and tested in
[`test/metrics.test.mjs`](test/metrics.test.mjs).

| Metric | What it is | Why |
|---|---|---|
| ΔE00 | CIEDE2000 color difference per pixel, averaged over the image. Reported per image, and as mean and median across images. | It tracks perceived color difference better than CIE76, which overweights saturated colors. Tested against the 34 reference pairs of Sharma, Wu and Dalal (2005). |
| SSIM | Structural similarity of the luma planes, 8 x 8 windows. | Mean color error cannot tell a clean shape from a smeared one with the same average. SSIM compares local structure. |
| Edge F1 | Edge pixels (Sobel gradient of L* of at least 5 per pixel) of source and SVG, matched within one pixel; the harmonic mean of precision and recall. | It asks whether edges are where the source has them. Bands, halos and extra contours cost precision; lost detail costs recall. |
| Leak | Share of fully opaque source pixels the SVG leaves less than 98% opaque. | These are the white dots and seams between shapes. Same definition as Vectorizely's scorer. |
| Anchors | Path, polygon, polyline, and basic shape points in the SVG (`rect`, `circle`, `ellipse`: 4; `line`: 2). | The points a person would edit. Counting basic shapes too stops primitive-heavy or pixel-rect SVGs from getting free zero-anchor geometry. |
| Bytes | The SVG as written, not minified or compressed. | File size as delivered. |

The results also give:

- **Mean and median side by side**, overall and per category. One broken export can move a
  mean a long way; the median shows the typical image.
- **Four decimals**, so near ties are visible as near ties instead of collapsing at two.
- **95% bootstrap intervals** of each mean (10,000 resamples of the images, fixed seed).
- **Paired gaps against OpenVector** on the same images, each with its own bootstrap interval.
  When the interval includes zero, this set cannot separate the two engines on that metric.
- **Quality against anchors.** An engine is on the frontier when no other has both fewer
  median anchors and lower mean ΔE00. Low error bought with many times the anchors is a
  trade, not a plain win.

## Engines

| Engine | Adapter | Settings |
|---|---|---|
| OpenVector | [`engines/openvector.mjs`](engines/openvector.mjs) | `openvector vectorize`, no options |
| Rustorizer | [`engines/rustorizer.mjs`](engines/rustorizer.mjs) | CLI defaults, no preset or per-image options |
| VTracer | [`engines/vtracer.mjs`](engines/vtracer.mjs) | library defaults (the WebAssembly build its authors publish) |
| ImageTracer.js | [`engines/imagetracer.mjs`](engines/imagetracer.mjs) | the `default` preset |
| AutoTrace | [`engines/autotrace.mjs`](engines/autotrace.mjs) | command-line defaults, and a second run with `-color-count 16` |
| Potrace | [`engines/potrace.mjs`](engines/potrace.mjs) | defaults on the image thresholded at 50% gray; line art only |

Potrace traces black and white, so it runs on the line art category and is reported in its own
table next to the color engines.

Rustorizer is measured from a pinned source revision, since its CLI does not expose a version
flag. Build `cargo build --release --locked -p vector-cli --bin rustorizer` in its checkout,
then set `RUSTORIZER_BIN` to that executable and `RUSTORIZER_COMMIT` to the full source commit.
The adapter records the executable's SHA-256 separately so cached traces cannot survive a
binary change. The revision selected on 9 December 2026 is
[`9bbb21b18487cbfb4519e757ec971b7a8ba2a7cf`](https://github.com/dqev/rustorizer/commit/9bbb21b18487cbfb4519e757ec971b7a8ba2a7cf).

### Add an engine

Add a file to `engines/` that default-exports an object (or an array of them):

```js
export default {
  id: 'myengine',              // folder name for its SVGs and its key in the CSV
  name: 'My Engine',
  set: 'color',                // 'bw' runs on the line art category only
  settings: 'defaults',        // shown in the results
  version: () => '1.2.3',      // return null when the engine is not installed
  trace: (image) => svgString, // may be async
};
```

`image` has `file` (path), `width`, `height`, `rgba` (8-bit, not premultiplied), `ppm()` and
`pbm()` (the image flattened onto white as binary PPM, or as a 50% threshold bitmap),
and `scratch` (a temporary folder). `trace` runs in a worker process that the harness kills at
the time limit, along with any command it started, so an adapter needs no timeout of its own.
Use the engine's defaults, or say in `settings` what you changed and why.

Cached traces are reused while the image, `version()` and `settings` stay the same. An engine
whose builds can share a version number adds `build: () => string` that differs between them
(OpenVector returns its binary's hash), so traces from another build are made again.

### Hosted tools: imported results

Tools that only exist as a website are not called by this harness, and some forbid integration.
Their SVGs can still be scored. Use the website's normal upload and download controls at its
defaults, then save each exported file as:

```
imported/<engine-id>/engine.json           {"name": "Tool", "settings": "defaults, 2026-12-01", "terms": "https://…"}
imported/<engine-id>/public/<image-id>.svg
```

`npm run bench` then scores them like any other engine and marks them as imported. Their rows,
tables and charts are published like any other engine's, but the viewer does not draw their
output as tiles, since a tile is a picture of the tool's SVG. `--tile-imported` draws them for a
local viewer that will not be published. An image
with no file is scored as a failure, so trace the whole set. `imported/` is ignored by git;
commit a folder only when the tool's terms allow publishing its output and scores.

Vectorizer.com and Vectorizely's terms were checked again on 2026-12-09. The existing
Vectorizer.AI exclusion below is from the 2026-11-30 review:

| Tool | Terms | Status |
|---|---|---|
| [Vectorizer.AI](https://vectorizer.ai/policies/terms) | Forbid automated access, "evaluation, benchmarking" of the service, and using its results to "develop, improve, or validate systems that compete with" it. Free output is a watermarked preview. | **Excluded.** Its exports must not be scored or published here. |
| [Vectorizer.com](https://www.vectorizer.com/terms) | Allow personal and commercial use, and forbid integrating the service into an application. | Captured through the website controls. The harness must never call the site. Service rejections remain failures in the scores. |
| [Vectorizely](https://vectorizely.com/terms) | Tracing runs in the browser, and users keep all rights to their images and output. | Captured in default Color mode with Auto colors. The site's default 1,200 px tracing limit is retained; the exported SVG is scored at the original image size. |
| Others (Adobe Express, Photopea, Recraft, and so on) | Not reviewed. | Leave out of committed results until their terms have been read and recorded here. |

The dated additions record the website capture date, settings and terms in each run. Hosted
exports have no trace timing: browser interaction and network time would not be comparable
with the local engines. Never pay for a tier, and never remove a watermark, to get exports
for this benchmark.

## Add images

`tools/sets.mjs` fetches, processes and records images. Write a sources file:

```json
{
  "packs": { "lucide": { "base": "https://cdn.jsdelivr.net/npm/lucide-static@0.468.0/icons/", "page": "https://github.com/lucide-icons/lucide", "author": "Lucide contributors", "license": "ISC" } },
  "images": [
    { "id": "line-lucide-key", "category": "lineart", "from": { "pack": "lucide", "path": "key.svg" }, "render": { "long": 256, "background": "#ffffff" } },
    { "id": "photo-heron", "category": "photo", "from": { "commons": "File:Example heron.jpg" }, "render": { "long": 512, "format": "jpeg", "quality": 0.9 } },
    { "id": "lowq-photo-heron-q20", "category": "lowq", "from": { "derive": "photo-heron" }, "render": { "format": "jpeg", "quality": 0.2 } }
  ]
}
```

Then `node tools/sets.mjs collect sources.json sets/public`. It refuses licenses outside the
allow-list, SVGs that embed bitmaps or need fonts, and takes author and license for Wikimedia
Commons and Art Institute of Chicago entries from their APIs. Rules for new images:

- Pick them before looking at how any engine does on them, and never drop one because of a
  result.
- Keep categories balanced, and add to the hidden set in the same proportion
  (`node tools/sets.mjs split` does the seeded split for a new batch).
- Rerun the whole benchmark afterwards. Results on different sets do not compare.

## What differs from Vectorizely's benchmark

This started from the [Vectorizely benchmark](https://vectorizely.com/vectorizer-benchmark/)
(MIT), which OpenVector was measured with before. Changes, and the reason for each:

| Vectorizely | Here | Reason |
|---|---|---|
| 20 images, all public | 145 images, 44 of them hidden | Twenty public images are easy to overfit, and OpenVector had been tuned on them. |
| CIE76 ΔE only | ΔE00, SSIM, edge F1 | One color average says nothing about shape. |
| Scored at 640 px after resampling | Scored at the source's pixel size | Resampling blurs the reference. |
| On white only | On white and on black | An opaque white fill on transparent art is invisible on white. |
| JPEG inputs scored against themselves | Scored against the clean original | Copying artifacts should not pay. |
| Mean ΔE at two decimals | Mean, median, four decimals, bootstrap intervals, paired gaps | One outlier swung the mean, and ties hid differences. |
| No account of anchors against quality | Frontier table and plot | Quality at 50 times the anchors is not the same result. |

## Limits

- No metric here judges curve quality directly: smoothness, well-placed corners, or how
  pleasant a path is to edit. Anchor counts and edge F1 are proxies.
- Pixel metrics favor engines that keep every tone. A deliberately simplified trace of a photo
  scores worse even when a person would prefer it.
- 145 images is still small. Categories hold 16 to 21 images, so per-category intervals are
  wide; read the per-category tables as leads, not rankings.
- The large tier is small too: 42 public images, six per category. Its per-category tables
  are anecdotes. Its logos and illustrations are clean SVG renders, so it does not yet cover
  logos as people upload them: resampled, compressed, photographed.
- Defaults are not best settings. An engine tuned per image would do better than its row here.

## Credits and licenses

Benchmark code: MIT (see [LICENSE](LICENSE)). The leak definition, the anchor count,
the viewBox fix for SVGs without one, the crop picker and the AutoTrace and Potrace invocations
follow the [Vectorizely benchmark](https://vectorizely.com/vectorizer-benchmark/) (MIT,
copyright 2026 Vectorizely); the code was rewritten for this harness. Images: see
[`sets/public/manifest.json`](sets/public/manifest.json) for the source, author and license of
each, and [`sets/public/NOTICE.md`](sets/public/NOTICE.md) for the license texts the MIT, ISC
and CC BY images require. The large tier has its own
[`manifest.json`](sets/public-large/manifest.json) and
[`NOTICE.md`](sets/public-large/NOTICE.md).
