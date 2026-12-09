# Vectorizer benchmark results: public-large set

42 images, measured 2026-12-09. ΔE00 and leak: lower is better. SSIM and edge F1: higher is better. Every SVG is drawn at its source's own pixel size and scored twice, flattened onto white and onto black; the ΔE00, SSIM and edge F1 columns are the mean of the two. The [README](../../README.md) explains the method and the conflict of interest: OpenVector's authors maintain this benchmark.

## Run

- Set: `public-large`, 42 images, digest `29f15eb623152f60bd237f31a4d1a01e1106603b6904a6c2ad1adfb6a0afbe81`
- Renderer: Chromium 159.0.8154.6 (Playwright 1.65.1), Node v24.21.0, linux 6.8.0-1047-oracle arm64
- Machine: 2 x Neoverse-N1, 8 GB of memory. Time limit per trace: 300 s
- Benchmark commit: 146a63c7e0610c7ace333f4f34070a0fd15d4f50 + local Rustorizer adapter and build metadata

| Engine | Version | Settings | Images |
|---|---|---|---:|
| Rustorizer | 9bbb21b18487cbfb4519e757ec971b7a8ba2a7cf | CLI defaults, no preset or per-image options | 42 |
| Vectorizely (imported) | website snapshot 2026-12-09 | Website defaults: Color mode, Auto colors, 1200 px default tracing limit; captured 2026-12-09 | 42 |
| Vectorizer.com (imported) | website snapshot 2026-12-09 | Website defaults, captured 2026-12-09 through upload and download controls | 42 |

## All images

| Engine | n | Failed | ΔE00 mean | 95% CI | ΔE00 median | SSIM mean | SSIM median | Edge F1 mean | Edge F1 median | Leak mean | Anchors median | KB median |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Vectorizely (imported) | 42 | 0 | 3.4539 | [2.6242, 4.3685] | 2.5377 | 0.8322 | 0.8891 | 0.6846 | 0.7041 | 0.068% | 4,660.5 | 92.2 |
| Vectorizer.com (imported) | 42 | 6 | 7.0658 | [2.8598, 12.1404] | 0.5939 | 0.8576 | 0.9805 | 0.8281 | 0.9924 | 14.715% | 22,554.5 | 574.5 |
| Rustorizer | 42 | 6 | 7.8759 | [3.7764, 12.6866] | 1.2633 | 0.8358 | 0.9573 | 0.8009 | 0.9630 | 14.339% | 23,727.5 | 337.6 |

The interval is a 95% bootstrap interval of the mean over images (10,000 resamples). An engine that fails or times out on an image is scored there as an empty SVG.

## By size

Size is the longest side of the source image in pixels. Each group has every column of the table above. Where a group mixes images drawn from SVG originals with raster originals (scans, photos, screenshots), each kind also has its own table: a clean render of a logo is an easier input than an upload of the same size.

### 1,024 px or more

42 images.

| Engine | n | Failed | ΔE00 mean | 95% CI | ΔE00 median | SSIM mean | SSIM median | Edge F1 mean | Edge F1 median | Leak mean | Anchors median | KB median |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Vectorizely (imported) | 42 | 0 | 3.4539 | [2.6242, 4.3685] | 2.5377 | 0.8322 | 0.8891 | 0.6846 | 0.7041 | 0.068% | 4,660.5 | 92.2 |
| Vectorizer.com (imported) | 42 | 6 | 7.0658 | [2.8598, 12.1404] | 0.5939 | 0.8576 | 0.9805 | 0.8281 | 0.9924 | 14.715% | 22,554.5 | 574.5 |
| Rustorizer | 42 | 6 | 7.8759 | [3.7764, 12.6866] | 1.2633 | 0.8358 | 0.9573 | 0.8009 | 0.9630 | 14.339% | 23,727.5 | 337.6 |

#### 1,024 px or more, drawn from SVG originals

12 images.

| Engine | n | Failed | ΔE00 mean | 95% CI | ΔE00 median | SSIM mean | SSIM median | Edge F1 mean | Edge F1 median | Leak mean | Anchors median | KB median |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Rustorizer | 12 | 0 | 0.6260 | [0.3451, 0.9490] | 0.4429 | 0.9720 | 0.9796 | 0.9583 | 0.9852 | 0.056% | 7,230.5 | 103.7 |
| Vectorizely (imported) | 12 | 0 | 1.3116 | [0.9214, 1.7187] | 1.1867 | 0.9276 | 0.9426 | 0.8379 | 0.8833 | 0.049% | 2,928.5 | 63.4 |
| Vectorizer.com (imported) | 12 | 1 | 4.0759 | [0.0875, 11.9949] | 0.1187 | 0.9407 | 0.9978 | 0.9113 | 0.9997 | 8.408% | 4,889.5 | 149.0 |

#### 1,024 px or more, raster originals

30 images.

| Engine | n | Failed | ΔE00 mean | 95% CI | ΔE00 median | SSIM mean | SSIM median | Edge F1 mean | Edge F1 median | Leak mean | Anchors median | KB median |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Vectorizely (imported) | 30 | 0 | 4.3108 | [3.3047, 5.4102] | 3.6350 | 0.7940 | 0.8630 | 0.6233 | 0.6778 | 0.076% | 11,006.5 | 203.4 |
| Vectorizer.com (imported) | 30 | 5 | 8.2618 | [2.9041, 14.1451] | 1.2791 | 0.8244 | 0.9614 | 0.7949 | 0.9822 | 17.239% | 53,641.5 | 1,381.3 |
| Rustorizer | 30 | 6 | 10.7759 | [5.2758, 17.0953] | 3.0667 | 0.7813 | 0.9087 | 0.7380 | 0.9567 | 20.052% | 32,089.0 | 411.8 |

## Head to head against Rustorizer

| Engine | ΔE00 gap | 95% CI | Rustorizer wins | Ties | Losses | SSIM gap | 95% CI | Edge F1 gap | 95% CI |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Vectorizely (imported) | -4.4220 | [-8.8817, -0.6955] | 31 | 0 | 11 | -0.0036 | [-0.0602, 0.0592] | -0.1163 | [-0.2049, -0.0240] |
| Vectorizer.com (imported) | -0.8101 | [-5.4678, 3.9136] | 4 | 3 | 35 | +0.0218 | [-0.0536, 0.0944] | +0.0272 | [-0.0830, 0.1311] |

Each gap is the other engine minus Rustorizer, averaged over the same images (paired). A positive ΔE00 gap, or a negative SSIM or edge F1 gap, favors Rustorizer. When the 95% bootstrap interval includes zero, the set cannot tell the two apart on that metric. Wins, ties and losses compare ΔE00 per image at four decimals.

## Leaders by category

| Category | Lowest ΔE00 | Highest SSIM | Highest edge F1 | Lowest leak |
|---|---|---|---|---|
| All images | Vectorizely (imported) (3.4539) | Vectorizer.com (imported) (0.8576) | Vectorizer.com (imported) (0.8281) | Vectorizely (imported) (0.068%) |
| Flat logos and marks | Rustorizer (0.7949) | Rustorizer (0.9629) | Rustorizer (0.9626) | Vectorizely (imported) (0.059%) |
| Line art and engravings | Vectorizely (imported) (7.6901) | Rustorizer (0.6218) | Rustorizer (0.6423) | Vectorizely (imported) (0.054%) |
| Flat illustration | Vectorizer.com (imported) (0.1251) | Vectorizer.com (imported) (0.9962) | Vectorizer.com (imported) (0.9898) | Vectorizer.com (imported) (0.036%) |
| UI screenshots and diagrams | Vectorizer.com (imported) (0.6155) | Vectorizer.com (imported) (0.9884) | Vectorizer.com (imported) (0.9928) | Vectorizer.com (imported) (0.018%) |
| Posters with text | Vectorizer.com (imported) (1.4349) | Vectorizer.com (imported) (0.9462) | Vectorizer.com (imported) (0.9828) | Rustorizer (0.028%) |
| Photos | Vectorizely (imported) (5.4708) | Vectorizer.com (imported) (0.7706) | Vectorizer.com (imported) (0.6810) | Vectorizely (imported) (0.033%) |
| Transparent-background art | Vectorizer.com (imported) (0.2015) | Vectorizer.com (imported) (0.9921) | Vectorizer.com (imported) (0.9875) | Rustorizer (0.147%) |

The engine with the best mean on each metric, among the color engines.

## By category

### Flat logos and marks

| Engine | n | ΔE00 mean | ΔE00 median | SSIM mean | SSIM median | Edge F1 mean | Edge F1 median | Leak mean | Anchors median |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Rustorizer | 6 | 0.7949 | 0.8375 | 0.9629 | 0.9697 | 0.9626 | 0.9880 | 0.075% | 7,699.0 |
| Vectorizely (imported) | 6 | 1.5770 | 1.9457 | 0.9062 | 0.9215 | 0.8326 | 0.8359 | 0.059% | 1,453.0 |
| Vectorizer.com (imported) | 6 | 8.0267 | 0.1613 | 0.8852 | 0.9974 | 0.8328 | 0.9999 | 16.779% | 2,451.0 |

### Line art and engravings

| Engine | n | ΔE00 mean | ΔE00 median | SSIM mean | SSIM median | Edge F1 mean | Edge F1 median | Leak mean | Anchors median |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Vectorizely (imported) | 6 | 7.6901 | 6.6740 | 0.5874 | 0.6333 | 0.6076 | 0.6775 | 0.054% | 78,076.5 |
| Rustorizer | 6 | 18.1659 | 7.9110 | 0.6218 | 0.6867 | 0.6423 | 0.9605 | 33.385% | 347,047.0 |
| Vectorizer.com (imported) | 6 | 29.4462 | 42.3700 | 0.4245 | 0.2688 | 0.3303 | 0.0000 | 67.045% | 0.0 |

### Flat illustration

| Engine | n | ΔE00 mean | ΔE00 median | SSIM mean | SSIM median | Edge F1 mean | Edge F1 median | Leak mean | Anchors median |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Vectorizer.com (imported) | 6 | 0.1251 | 0.1046 | 0.9962 | 0.9978 | 0.9898 | 0.9982 | 0.036% | 6,794.0 |
| Rustorizer | 6 | 0.4571 | 0.3998 | 0.9811 | 0.9820 | 0.9541 | 0.9818 | 0.038% | 6,870.5 |
| Vectorizely (imported) | 6 | 1.0461 | 1.1301 | 0.9490 | 0.9478 | 0.8433 | 0.9034 | 0.038% | 3,339.0 |

### UI screenshots and diagrams

| Engine | n | ΔE00 mean | ΔE00 median | SSIM mean | SSIM median | Edge F1 mean | Edge F1 median | Leak mean | Anchors median |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Vectorizer.com (imported) | 6 | 0.6155 | 0.5089 | 0.9884 | 0.9913 | 0.9928 | 0.9964 | 0.018% | 53,641.5 |
| Vectorizely (imported) | 6 | 4.6291 | 3.9831 | 0.8372 | 0.8745 | 0.4892 | 0.5246 | 0.020% | 2,779.5 |
| Rustorizer | 6 | 9.0163 | 0.9560 | 0.8522 | 0.9651 | 0.8077 | 0.9592 | 16.681% | 25,787.5 |

### Posters with text

| Engine | n | ΔE00 mean | ΔE00 median | SSIM mean | SSIM median | Edge F1 mean | Edge F1 median | Leak mean | Anchors median |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Vectorizer.com (imported) | 6 | 1.4349 | 1.4184 | 0.9462 | 0.9559 | 0.9828 | 0.9939 | 0.496% | 95,880.0 |
| Rustorizer | 6 | 2.6572 | 2.4634 | 0.9233 | 0.9284 | 0.9606 | 0.9745 | 0.028% | 122,548.0 |
| Vectorizely (imported) | 6 | 2.7871 | 2.7990 | 0.8747 | 0.8823 | 0.7651 | 0.7934 | 0.087% | 5,854.0 |

### Photos

| Engine | n | ΔE00 mean | ΔE00 median | SSIM mean | SSIM median | Edge F1 mean | Edge F1 median | Leak mean | Anchors median |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Vectorizely (imported) | 6 | 5.4708 | 5.1027 | 0.7196 | 0.7160 | 0.4301 | 0.4012 | 0.033% | 53,087.0 |
| Vectorizer.com (imported) | 6 | 9.6109 | 3.0033 | 0.7706 | 0.8760 | 0.6810 | 0.8389 | 18.343% | 155,717.0 |
| Rustorizer | 6 | 23.4106 | 23.8777 | 0.5299 | 0.5182 | 0.3176 | 0.1909 | 50.021% | 17,287.0 |

### Transparent-background art

| Engine | n | ΔE00 mean | ΔE00 median | SSIM mean | SSIM median | Edge F1 mean | Edge F1 median | Leak mean | Anchors median |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Vectorizer.com (imported) | 6 | 0.2015 | 0.0396 | 0.9921 | 0.9990 | 0.9875 | 1.0000 | 0.291% | 2,031.0 |
| Rustorizer | 6 | 0.6294 | 0.1451 | 0.9792 | 0.9947 | 0.9618 | 0.9910 | 0.147% | 1,560.5 |
| Vectorizely (imported) | 6 | 0.9769 | 0.6728 | 0.9509 | 0.9665 | 0.8244 | 0.8207 | 0.187% | 703.5 |

## White against black on transparent sources

| Engine | n | ΔE00 on white | ΔE00 on black | Leak mean |
|---|---:|---:|---:|---:|
| Vectorizer.com (imported) | 6 | 0.2018 | 0.2012 | 0.291% |
| Rustorizer | 6 | 0.6283 | 0.6305 | 0.147% |
| Vectorizely (imported) | 6 | 1.0362 | 0.9175 | 0.187% |

An engine that paints an opaque background behind transparent art looks fine on a page of that color and wrong on any other. The gap between the two columns is that cost.

## Quality against anchor points

| Engine | Anchors median | KB median | ΔE00 mean | Edge F1 mean | On the frontier |
|---|---:|---:|---:|---:|---:|
| Vectorizely (imported) | 4,660.5 | 92.2 | 3.4539 | 0.6846 | yes |
| Vectorizer.com (imported) | 22,554.5 | 574.5 | 7.0658 | 0.8281 | no |
| Rustorizer | 23,727.5 | 337.6 | 7.8759 | 0.8009 | no |

An engine is on the frontier when no other engine has both fewer anchor points and lower mean ΔE00. Fewer anchors make an SVG smaller and easier to edit, so low error bought with many times the anchors is a different trade, not a plain win. [viewer.html](viewer.html) plots this per category.

## Where Rustorizer loses

Rustorizer has the lowest ΔE00 on 4 of 42 images. The largest gaps to the best other engine:

| Image | Category | Rustorizer ΔE00 | Best other | Its ΔE00 | Gap |
|---|---|---:|---:|---:|---:|
| ui-antigenic-shift | ui | 47.5166 | Vectorizer.com (imported) | 0.5609 | +46.9557 |
| photo-wilderness | photo | 40.6337 | Vectorizer.com (imported) | 2.1113 | +38.5224 |
| photo-squirrel | photo | 41.6529 | Vectorizer.com (imported) | 3.2417 | +38.4112 |
| line-amman-geschlechterbuch | lineart | 42.9603 | Vectorizely (imported) | 5.1823 | +37.7780 |
| photo-iss-earth | photo | 43.2987 | Vectorizely (imported) | 5.5221 | +37.7766 |
| line-millet-portrait | lineart | 45.2516 | Vectorizely (imported) | 7.5338 | +37.7178 |
| poster-noah | poster | 4.8436 | Vectorizer.com (imported) | 1.7168 | +3.1269 |
| ui-godot-editor | ui | 4.0248 | Vectorizer.com (imported) | 1.7520 | +2.2728 |
| photo-central-park | photo | 7.1216 | Vectorizer.com (imported) | 4.8935 | +2.2280 |
| photo-yellow-flower | photo | 3.2358 | Vectorizer.com (imported) | 1.3552 | +1.8806 |
| photo-luxembourg-city-hall | photo | 4.5206 | Vectorizer.com (imported) | 2.7648 | +1.7558 |
| line-arbo-yule-log | lineart | 4.2487 | Vectorizer.com (imported) | 2.7335 | +1.5152 |

## Trace time

| Size | Engine | Traces | Timed out | p50 s | p90 s | Max s | p50 against Rustorizer |
|---|---|---:|---:|---:|---:|---:|---:|
| 1,024 px or more | Rustorizer | 42 | 6 | 5.138 | 300.000 | 300.000 | 1.0× |

Wall-clock seconds one engine spent on one image, on the machine named under Run. p50 and p90 are nearest-rank percentiles over the images of the row. A trace stopped at the 300 s limit counts as 300 s, so a figure at the limit is a floor; a trace that failed another way has no time and is left out. The last column is the p50 divided by Rustorizer's p50 on the same images, next to the seconds it comes from: a large ratio between two times of a few milliseconds is mostly start-up cost. Decoding the image and converting it to PNM for the engines that need it are not timed; starting a command-line engine's process is. The engines run in different runtimes (native, WebAssembly, JavaScript), so times are reported and not ranked.

## Failures

| Engine | Image | Status |
|---|---|---|
| Vectorizer.com (imported) | logo-great-seal | missing |
| Vectorizer.com (imported) | line-therond-hall | missing |
| Vectorizer.com (imported) | line-cranach-fall | missing |
| Rustorizer | line-amman-geschlechterbuch | timed out |
| Vectorizer.com (imported) | line-amman-geschlechterbuch | missing |
| Rustorizer | line-millet-portrait | timed out |
| Vectorizer.com (imported) | line-millet-portrait | missing |
| Rustorizer | ui-antigenic-shift | timed out |
| Rustorizer | photo-wilderness | timed out |
| Rustorizer | photo-iss-earth | timed out |
| Vectorizer.com (imported) | photo-iss-earth | missing |
| Rustorizer | photo-squirrel | timed out |
