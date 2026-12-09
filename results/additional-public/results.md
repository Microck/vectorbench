# Vectorizer benchmark results: public set

101 images, measured 2026-12-09. ΔE00 and leak: lower is better. SSIM and edge F1: higher is better. Every SVG is drawn at its source's own pixel size and scored twice, flattened onto white and onto black; the ΔE00, SSIM and edge F1 columns are the mean of the two. The [README](../../README.md) explains the method and the conflict of interest: OpenVector's authors maintain this benchmark.

## Run

- Set: `public`, 101 images, digest `4cc4811c662c4b585c965aec10eecfa3cda1f71bbd468d304c30cd65a1a5df1b`
- Renderer: Chromium 159.0.8154.6 (Playwright 1.65.1), Node v24.21.0, linux 6.8.0-1047-oracle arm64
- Machine: 2 x Neoverse-N1, 8 GB of memory. Time limit per trace: 300 s
- Benchmark commit: 146a63c7e0610c7ace333f4f34070a0fd15d4f50 + local Rustorizer adapter and build metadata

| Engine | Version | Settings | Images |
|---|---|---|---:|
| Rustorizer | 9bbb21b18487cbfb4519e757ec971b7a8ba2a7cf | CLI defaults, no preset or per-image options | 101 |
| Vectorizely (imported) | website snapshot 2026-12-09 | Website defaults: Color mode, Auto colors, 1200 px default tracing limit; captured 2026-12-09 | 101 |
| Vectorizer.com (imported) | website snapshot 2026-12-09 | Website defaults, captured 2026-12-09 through upload and download controls | 101 |

## All images

| Engine | n | Failed | ΔE00 mean | 95% CI | ΔE00 median | SSIM mean | SSIM median | Edge F1 mean | Edge F1 median | Leak mean | Anchors median | KB median |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Vectorizer.com (imported) | 101 | 0 | 1.2448 | [0.9615, 1.5499] | 0.7103 | 0.9533 | 0.9863 | 0.9731 | 0.9958 | 1.147% | 396.0 | 12.7 |
| Vectorizely (imported) | 101 | 0 | 1.7821 | [1.4457, 2.1405] | 1.2594 | 0.9275 | 0.9634 | 0.9545 | 0.9939 | 0.194% | 724.0 | 15.8 |
| Rustorizer | 101 | 0 | 2.5134 | [1.9260, 3.1946] | 1.3050 | 0.9074 | 0.9566 | 0.9462 | 0.9854 | 0.377% | 587.0 | 13.3 |

The interval is a 95% bootstrap interval of the mean over images (10,000 resamples). An engine that fails or times out on an image is scored there as an empty SVG.

## By size

Size is the longest side of the source image in pixels. Each group has every column of the table above. Where a group mixes images drawn from SVG originals with raster originals (scans, photos, screenshots), each kind also has its own table: a clean render of a logo is an easier input than an upload of the same size.

### Up to 256 px

62 images.

| Engine | n | Failed | ΔE00 mean | 95% CI | ΔE00 median | SSIM mean | SSIM median | Edge F1 mean | Edge F1 median | Leak mean | Anchors median | KB median |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Vectorizer.com (imported) | 62 | 0 | 0.5843 | [0.4379, 0.7411] | 0.3021 | 0.9789 | 0.9904 | 0.9865 | 0.9996 | 0.734% | 177.0 | 5.4 |
| Vectorizely (imported) | 62 | 0 | 0.9335 | [0.7495, 1.1283] | 0.6551 | 0.9657 | 0.9802 | 0.9845 | 0.9984 | 0.284% | 317.0 | 7.6 |
| Rustorizer | 62 | 0 | 1.3869 | [1.0009, 1.8216] | 0.7435 | 0.9495 | 0.9654 | 0.9814 | 0.9944 | 0.482% | 193.5 | 3.8 |

#### Up to 256 px, drawn from SVG originals

57 images.

| Engine | n | Failed | ΔE00 mean | 95% CI | ΔE00 median | SSIM mean | SSIM median | Edge F1 mean | Edge F1 median | Leak mean | Anchors median | KB median |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Vectorizer.com (imported) | 57 | 0 | 0.5236 | [0.3805, 0.6765] | 0.1756 | 0.9802 | 0.9939 | 0.9887 | 0.9999 | 0.657% | 148.0 | 4.8 |
| Vectorizely (imported) | 57 | 0 | 0.8703 | [0.6801, 1.0720] | 0.5099 | 0.9669 | 0.9817 | 0.9861 | 0.9984 | 0.308% | 226.0 | 5.9 |
| Rustorizer | 57 | 0 | 1.3737 | [0.9631, 1.8287] | 0.5795 | 0.9490 | 0.9649 | 0.9822 | 0.9951 | 0.508% | 166.0 | 3.2 |

#### Up to 256 px, raster originals

5 images.

| Engine | n | Failed | ΔE00 mean | 95% CI | ΔE00 median | SSIM mean | SSIM median | Edge F1 mean | Edge F1 median | Leak mean | Anchors median | KB median |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Vectorizer.com (imported) | 5 | 0 | 1.2767 | [0.9397, 1.8064] | 1.0217 | 0.9636 | 0.9612 | 0.9616 | 0.9674 | 1.610% | 571.0 | 18.4 |
| Rustorizer | 5 | 0 | 1.5374 | [0.8597, 2.5467] | 0.9417 | 0.9549 | 0.9689 | 0.9719 | 0.9754 | 0.185% | 587.0 | 13.6 |
| Vectorizely (imported) | 5 | 0 | 1.6545 | [1.2911, 2.0179] | 1.6547 | 0.9512 | 0.9510 | 0.9661 | 0.9855 | 0.001% | 832.0 | 19.5 |

### 257 to 1,023 px

39 images.

| Engine | n | Failed | ΔE00 mean | 95% CI | ΔE00 median | SSIM mean | SSIM median | Edge F1 mean | Edge F1 median | Leak mean | Anchors median | KB median |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Vectorizer.com (imported) | 39 | 0 | 2.2948 | [1.7232, 2.8682] | 2.3709 | 0.9127 | 0.9274 | 0.9519 | 0.9775 | 1.803% | 9,380.0 | 277.6 |
| Vectorizely (imported) | 39 | 0 | 3.1312 | [2.4858, 3.7613] | 3.2382 | 0.8669 | 0.8504 | 0.9067 | 0.9301 | 0.051% | 9,048.0 | 167.2 |
| Rustorizer | 39 | 0 | 4.3044 | [3.1197, 5.8159] | 3.6336 | 0.8405 | 0.8538 | 0.8904 | 0.9122 | 0.209% | 6,746.0 | 141.3 |

#### 257 to 1,023 px, drawn from SVG originals

12 images.

| Engine | n | Failed | ΔE00 mean | 95% CI | ΔE00 median | SSIM mean | SSIM median | Edge F1 mean | Edge F1 median | Leak mean | Anchors median | KB median |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Vectorizer.com (imported) | 12 | 0 | 0.4329 | [0.1096, 0.9011] | 0.1356 | 0.9915 | 0.9981 | 0.9968 | 1.0000 | 0.362% | 422.0 | 13.7 |
| Rustorizer | 12 | 0 | 0.7946 | [0.3641, 1.3279] | 0.5669 | 0.9708 | 0.9711 | 0.9746 | 0.9916 | 0.378% | 336.0 | 5.4 |
| Vectorizely (imported) | 12 | 0 | 0.8328 | [0.4214, 1.2946] | 0.4873 | 0.9833 | 0.9900 | 0.9951 | 0.9990 | 0.094% | 276.5 | 6.5 |

#### 257 to 1,023 px, raster originals

27 images.

| Engine | n | Failed | ΔE00 mean | 95% CI | ΔE00 median | SSIM mean | SSIM median | Edge F1 mean | Edge F1 median | Leak mean | Anchors median | KB median |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Vectorizer.com (imported) | 27 | 0 | 3.1222 | [2.5216, 3.7222] | 3.5483 | 0.8777 | 0.8592 | 0.9319 | 0.9415 | 2.443% | 17,140.0 | 479.7 |
| Vectorizely (imported) | 27 | 0 | 4.1527 | [3.5370, 4.7554] | 4.3778 | 0.8152 | 0.8120 | 0.8675 | 0.9040 | 0.032% | 31,609.0 | 594.9 |
| Rustorizer | 27 | 0 | 5.8643 | [4.4648, 7.7083] | 5.4987 | 0.7826 | 0.7881 | 0.8529 | 0.8763 | 0.134% | 29,407.0 | 571.7 |

## Head to head against Rustorizer

| Engine | ΔE00 gap | 95% CI | Rustorizer wins | Ties | Losses | SSIM gap | 95% CI | Edge F1 gap | 95% CI |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Vectorizely (imported) | -0.7313 | [-1.2594, -0.3529] | 32 | 0 | 69 | +0.0201 | [0.0112, 0.0303] | +0.0083 | [-0.0083, 0.0241] |
| Vectorizer.com (imported) | -1.2686 | [-1.7879, -0.8835] | 7 | 0 | 94 | +0.0459 | [0.0343, 0.0590] | +0.0269 | [0.0154, 0.0402] |

Each gap is the other engine minus Rustorizer, averaged over the same images (paired). A positive ΔE00 gap, or a negative SSIM or edge F1 gap, favors Rustorizer. When the 95% bootstrap interval includes zero, the set cannot tell the two apart on that metric. Wins, ties and losses compare ΔE00 per image at four decimals.

## Leaders by category

| Category | Lowest ΔE00 | Highest SSIM | Highest edge F1 | Lowest leak |
|---|---|---|---|---|
| All images | Vectorizer.com (imported) (1.2448) | Vectorizer.com (imported) (0.9533) | Vectorizer.com (imported) (0.9731) | Vectorizely (imported) (0.194%) |
| Flat logos and marks | Vectorizer.com (imported) (0.0569) | Vectorizer.com (imported) (0.9991) | Vectorizer.com (imported) (0.9999) | Vectorizely (imported) (0.074%) |
| Line art and engravings | Vectorizer.com (imported) (1.4261) | Vectorizer.com (imported) (0.9484) | Vectorizer.com (imported) (0.9900) | Vectorizely (imported) (0.039%) |
| Flat illustration | Vectorizer.com (imported) (0.1399) | Vectorizer.com (imported) (0.9972) | Vectorizer.com (imported) (0.9980) | Vectorizely (imported) (0.000%) |
| Gradients and shaded icons | Vectorizer.com (imported) (0.6280) | Vectorizer.com (imported) (0.9719) | Vectorizer.com (imported) (0.9795) | Vectorizely (imported) (0.005%) |
| Photos | Vectorizer.com (imported) (3.8678) | Vectorizer.com (imported) (0.8457) | Vectorizer.com (imported) (0.9014) | Vectorizely (imported) (0.005%) |
| Low-quality JPEGs | Vectorizer.com (imported) (2.0486) | Vectorizer.com (imported) (0.9326) | Vectorizer.com (imported) (0.9663) | Vectorizely (imported) (0.035%) |
| Small icons (48 px or less) | Vectorizer.com (imported) (1.0827) | Vectorizely (imported) (0.9631) | Vectorizely (imported) (0.9891) | Vectorizely (imported) (1.439%) |
| Transparent-background art | Vectorizer.com (imported) (0.7170) | Vectorizer.com (imported) (0.9722) | Rustorizer (0.9661) | Vectorizely (imported) (0.015%) |

The engine with the best mean on each metric, among the color engines.

## By category

### Flat logos and marks

| Engine | n | ΔE00 mean | ΔE00 median | SSIM mean | SSIM median | Edge F1 mean | Edge F1 median | Leak mean | Anchors median |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Vectorizer.com (imported) | 14 | 0.0569 | 0.0516 | 0.9991 | 0.9992 | 0.9999 | 1.0000 | 0.090% | 102.5 |
| Vectorizely (imported) | 14 | 0.1632 | 0.1598 | 0.9943 | 0.9951 | 0.9989 | 0.9995 | 0.074% | 97.0 |
| Rustorizer | 14 | 0.1999 | 0.1857 | 0.9884 | 0.9911 | 0.9866 | 0.9986 | 0.329% | 92.0 |

### Line art and engravings

| Engine | n | ΔE00 mean | ΔE00 median | SSIM mean | SSIM median | Edge F1 mean | Edge F1 median | Leak mean | Anchors median |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Vectorizer.com (imported) | 15 | 1.4261 | 0.3999 | 0.9484 | 0.9846 | 0.9900 | 0.9999 | 1.060% | 3,935.0 |
| Vectorizely (imported) | 15 | 2.3389 | 1.8857 | 0.8645 | 0.8098 | 0.9153 | 0.9798 | 0.039% | 237.0 |
| Rustorizer | 15 | 4.1028 | 1.4254 | 0.8415 | 0.8947 | 0.9264 | 0.9854 | 0.063% | 2,056.0 |

### Flat illustration

| Engine | n | ΔE00 mean | ΔE00 median | SSIM mean | SSIM median | Edge F1 mean | Edge F1 median | Leak mean | Anchors median |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Vectorizer.com (imported) | 12 | 0.1399 | 0.1065 | 0.9972 | 0.9976 | 0.9980 | 1.0000 | 0.137% | 264.0 |
| Rustorizer | 12 | 0.4619 | 0.3817 | 0.9742 | 0.9720 | 0.9931 | 0.9962 | 0.055% | 328.5 |
| Vectorizely (imported) | 12 | 0.6274 | 0.4262 | 0.9804 | 0.9833 | 0.9946 | 0.9976 | 0.000% | 476.0 |

### Gradients and shaded icons

| Engine | n | ΔE00 mean | ΔE00 median | SSIM mean | SSIM median | Edge F1 mean | Edge F1 median | Leak mean | Anchors median |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Vectorizer.com (imported) | 13 | 0.6280 | 0.4572 | 0.9719 | 0.9747 | 0.9795 | 0.9821 | 0.057% | 668.0 |
| Vectorizely (imported) | 13 | 1.5252 | 1.2622 | 0.9400 | 0.9412 | 0.9636 | 0.9658 | 0.005% | 1,754.0 |
| Rustorizer | 13 | 1.6217 | 1.3050 | 0.9348 | 0.9425 | 0.9683 | 0.9803 | 0.038% | 1,122.0 |

### Photos

| Engine | n | ΔE00 mean | ΔE00 median | SSIM mean | SSIM median | Edge F1 mean | Edge F1 median | Leak mean | Anchors median |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Vectorizer.com (imported) | 13 | 3.8678 | 4.0576 | 0.8457 | 0.8514 | 0.9014 | 0.9162 | 3.121% | 18,396.0 |
| Vectorizely (imported) | 13 | 4.6134 | 4.4177 | 0.8209 | 0.8230 | 0.8776 | 0.9040 | 0.005% | 34,045.0 |
| Rustorizer | 13 | 5.9199 | 5.7926 | 0.7782 | 0.7827 | 0.8331 | 0.8418 | 0.163% | 41,573.0 |

### Low-quality JPEGs

| Engine | n | ΔE00 mean | ΔE00 median | SSIM mean | SSIM median | Edge F1 mean | Edge F1 median | Leak mean | Anchors median |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Vectorizer.com (imported) | 11 | 2.0486 | 1.5347 | 0.9326 | 0.9518 | 0.9663 | 0.9861 | 1.212% | 2,103.0 |
| Vectorizely (imported) | 11 | 2.3724 | 1.5168 | 0.9187 | 0.9364 | 0.9608 | 0.9892 | 0.035% | 2,805.0 |
| Rustorizer | 11 | 3.8752 | 3.7779 | 0.8931 | 0.9103 | 0.9229 | 0.9343 | 0.149% | 3,607.0 |

### Small icons (48 px or less)

| Engine | n | ΔE00 mean | ΔE00 median | SSIM mean | SSIM median | Edge F1 mean | Edge F1 median | Leak mean | Anchors median |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Vectorizer.com (imported) | 12 | 1.0827 | 1.0342 | 0.9603 | 0.9869 | 0.9800 | 0.9918 | 2.799% | 72.0 |
| Vectorizely (imported) | 12 | 1.3881 | 1.4192 | 0.9631 | 0.9781 | 0.9891 | 1.0000 | 1.439% | 127.0 |
| Rustorizer | 12 | 2.6621 | 2.5106 | 0.8982 | 0.8952 | 0.9788 | 0.9910 | 1.974% | 57.5 |

### Transparent-background art

| Engine | n | ΔE00 mean | ΔE00 median | SSIM mean | SSIM median | Edge F1 mean | Edge F1 median | Leak mean | Anchors median |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Vectorizer.com (imported) | 11 | 0.7170 | 0.8711 | 0.9722 | 0.9671 | 0.9654 | 0.9791 | 0.797% | 680.0 |
| Rustorizer | 11 | 1.0329 | 0.9040 | 0.9660 | 0.9689 | 0.9661 | 0.9754 | 0.354% | 744.0 |
| Vectorizely (imported) | 11 | 1.1403 | 1.2594 | 0.9520 | 0.9510 | 0.9434 | 0.9749 | 0.015% | 1,380.0 |

## White against black on transparent sources

| Engine | n | ΔE00 on white | ΔE00 on black | Leak mean |
|---|---:|---:|---:|---:|
| Vectorizer.com (imported) | 11 | 0.7100 | 0.7241 | 0.797% |
| Rustorizer | 11 | 0.9938 | 1.0721 | 0.354% |
| Vectorizely (imported) | 11 | 1.1084 | 1.1723 | 0.015% |

An engine that paints an opaque background behind transparent art looks fine on a page of that color and wrong on any other. The gap between the two columns is that cost.

## Quality against anchor points

| Engine | Anchors median | KB median | ΔE00 mean | Edge F1 mean | On the frontier |
|---|---:|---:|---:|---:|---:|
| Vectorizer.com (imported) | 396.0 | 12.7 | 1.2448 | 0.9731 | yes |
| Rustorizer | 587.0 | 13.3 | 2.5134 | 0.9462 | no |
| Vectorizely (imported) | 724.0 | 15.8 | 1.7821 | 0.9545 | no |

An engine is on the frontier when no other engine has both fewer anchor points and lower mean ΔE00. Fewer anchors make an SVG smaller and easier to edit, so low error bought with many times the anchors is a different trade, not a plain win. [viewer.html](viewer.html) plots this per category.

## Where Rustorizer loses

Rustorizer has the lowest ΔE00 on 6 of 101 images. The largest gaps to the best other engine:

| Image | Category | Rustorizer ΔE00 | Best other | Its ΔE00 | Gap |
|---|---|---:|---:|---:|---:|
| line-nanteuil-mole | lineart | 25.1814 | Vectorizer.com (imported) | 3.4580 | +21.7234 |
| lowq-grad-fluent-avocado-q30 | lowq | 7.9348 | Vectorizely (imported) | 1.3769 | +6.5579 |
| small-linux-24 | small | 6.1212 | Vectorizer.com (imported) | 1.3535 | +4.7677 |
| photo-bananas | photo | 8.3278 | Vectorizer.com (imported) | 4.0576 | +4.2702 |
| grad-penguin | gradient | 5.1053 | Vectorizer.com (imported) | 0.8656 | +4.2396 |
| line-ruisdael-cottage | lineart | 9.0728 | Vectorizer.com (imported) | 5.2841 | +3.7887 |
| photo-train | photo | 8.4097 | Vectorizer.com (imported) | 4.6641 | +3.7456 |
| lowq-grad-tango-question-q20 | lowq | 4.5831 | Vectorizely (imported) | 1.4573 | +3.1258 |
| line-millet-water-cans | lineart | 6.4482 | Vectorizer.com (imported) | 3.3290 | +3.1192 |
| lowq-illus-fluent-camping-q40 | lowq | 3.7779 | Vectorizely (imported) | 0.6799 | +3.0980 |
| small-tango-important-48 | small | 4.3627 | Vectorizer.com (imported) | 1.3163 | +3.0464 |
| small-git-16 | small | 3.8497 | Vectorizer.com (imported) | 0.8738 | +2.9759 |

## Trace time

| Size | Engine | Traces | Timed out | p50 s | p90 s | Max s | p50 against Rustorizer |
|---|---|---:|---:|---:|---:|---:|---:|
| All images | Rustorizer | 101 | 0 | 0.105 | 1.134 | 3.888 | 1.0× |
| Up to 256 px | Rustorizer | 62 | 0 | 0.067 | 0.170 | 0.300 | 1.0× |
| 257 to 1,023 px | Rustorizer | 39 | 0 | 0.379 | 1.952 | 3.888 | 1.0× |

Wall-clock seconds one engine spent on one image, on the machine named under Run. p50 and p90 are nearest-rank percentiles over the images of the row. A trace stopped at the 300 s limit counts as 300 s, so a figure at the limit is a floor; a trace that failed another way has no time and is left out. The last column is the p50 divided by Rustorizer's p50 on the same images, next to the seconds it comes from: a large ratio between two times of a few milliseconds is mostly start-up cost. Decoding the image and converting it to PNM for the engines that need it are not timed; starting a command-line engine's process is. The engines run in different runtimes (native, WebAssembly, JavaScript), so times are reported and not ranked.
