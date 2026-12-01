# Vectorizer benchmark results: public-large set

42 images, measured 2026-12-01. ΔE00 and leak: lower is better. SSIM and edge F1: higher is better. Every SVG is drawn at its source's own pixel size and scored twice, flattened onto white and onto black; the ΔE00, SSIM and edge F1 columns are the mean of the two. The [README](../../README.md) explains the method and the conflict of interest: OpenVector's authors maintain this benchmark.

## Run

- Set: `public-large`, 42 images, digest `29f15eb623152f60bd237f31a4d1a01e1106603b6904a6c2ad1adfb6a0afbe81`
- Renderer: Chromium 159.0.8154.6 (Playwright 1.65.1), Node v24.21.0, linux 6.8.0-1047-oracle arm64
- Machine: 2 x Neoverse-N1, 8 GB of memory. Time limit per trace: 300 s
- Benchmark commit: 397ba588c86b7e7767969e85eb0e4401a4edca3c

| Engine | Version | Settings | Images |
|---|---|---|---:|
| AutoTrace | 0.40.0 | command-line defaults, on the image flattened onto white | 42 |
| AutoTrace, 16 colors | 0.40.0 | `-color-count 16`, on the image flattened onto white | 42 |
| ImageTracer.js | 1.2.6 | the 'default' preset | 42 |
| OpenVector | 0.1.7 (e455094) | `openvector vectorize` with no options (automatic mode) | 42 |
| Potrace | 1.16 | command-line defaults, on the image thresholded at 50% gray | 6 |
| VTracer | 1.0.0-alpha.4 | library defaults | 42 |

## All images

| Engine | n | Failed | ΔE00 mean | 95% CI | ΔE00 median | SSIM mean | SSIM median | Edge F1 mean | Edge F1 median | Leak mean | Anchors median | KB median |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| VTracer | 42 | 0 | 3.0528 | [2.1719, 4.0384] | 1.9445 | 0.9074 | 0.9437 | 0.9232 | 0.9631 | 0.002% | 65,056.0 | 1,436.7 |
| ImageTracer.js | 42 | 1 | 3.9245 | [2.4086, 6.1822] | 2.2065 | 0.8739 | 0.9388 | 0.8898 | 0.9540 | 9.717% | 117,054.0 | 3,447.3 |
| AutoTrace, 16 colors | 42 | 1 | 8.6071 | [5.6497, 11.9899] | 4.0686 | 0.8022 | 0.8869 | 0.8650 | 0.9293 | 5.271% | 155,970.5 | 3,583.9 |
| OpenVector | 42 | 14 | 16.8596 | [10.4499, 23.4118] | 2.6886 | 0.7097 | 0.7600 | 0.5941 | 0.8605 | 36.436% | 4,655.5 | 201.9 |
| AutoTrace | 42 | 15 | 22.3318 | [16.6413, 28.3870] | 15.5620 | 0.5818 | 0.6545 | 0.4639 | 0.5144 | 38.519% | 114,947.5 | 44,350.1 |

The interval is a 95% bootstrap interval of the mean over images (10,000 resamples). An engine that fails or times out on an image is scored there as an empty SVG.

## By size

Size is the longest side of the source image in pixels. Each group has every column of the table above. Where a group mixes images drawn from SVG originals with raster originals (scans, photos, screenshots), each kind also has its own table: a clean render of a logo is an easier input than an upload of the same size.

### 1,024 px or more

42 images.

| Engine | n | Failed | ΔE00 mean | 95% CI | ΔE00 median | SSIM mean | SSIM median | Edge F1 mean | Edge F1 median | Leak mean | Anchors median | KB median |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| VTracer | 42 | 0 | 3.0528 | [2.1719, 4.0384] | 1.9445 | 0.9074 | 0.9437 | 0.9232 | 0.9631 | 0.002% | 65,056.0 | 1,436.7 |
| ImageTracer.js | 42 | 1 | 3.9245 | [2.4086, 6.1822] | 2.2065 | 0.8739 | 0.9388 | 0.8898 | 0.9540 | 9.717% | 117,054.0 | 3,447.3 |
| AutoTrace, 16 colors | 42 | 1 | 8.6071 | [5.6497, 11.9899] | 4.0686 | 0.8022 | 0.8869 | 0.8650 | 0.9293 | 5.271% | 155,970.5 | 3,583.9 |
| OpenVector | 42 | 14 | 16.8596 | [10.4499, 23.4118] | 2.6886 | 0.7097 | 0.7600 | 0.5941 | 0.8605 | 36.436% | 4,655.5 | 201.9 |
| AutoTrace | 42 | 15 | 22.3318 | [16.6413, 28.3870] | 15.5620 | 0.5818 | 0.6545 | 0.4639 | 0.5144 | 38.519% | 114,947.5 | 44,350.1 |

#### 1,024 px or more, drawn from SVG originals

12 images.

| Engine | n | Failed | ΔE00 mean | 95% CI | ΔE00 median | SSIM mean | SSIM median | Edge F1 mean | Edge F1 median | Leak mean | Anchors median | KB median |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| VTracer | 12 | 0 | 1.1200 | [0.7673, 1.4950] | 1.0295 | 0.9587 | 0.9686 | 0.9614 | 0.9803 | 0.000% | 8,804.5 | 228.3 |
| AutoTrace, 16 colors | 12 | 0 | 1.2297 | [0.8013, 1.6700] | 1.0253 | 0.9474 | 0.9624 | 0.9438 | 0.9722 | 0.778% | 74,874.5 | 1,637.6 |
| ImageTracer.js | 12 | 0 | 1.7400 | [0.8939, 2.9404] | 1.2334 | 0.9536 | 0.9662 | 0.9189 | 0.9728 | 1.805% | 16,604.5 | 485.6 |
| AutoTrace | 12 | 0 | 2.0694 | [0.9415, 3.6127] | 1.4122 | 0.8960 | 0.9305 | 0.8456 | 0.9249 | 2.629% | 195,672.5 | 4,781.8 |
| OpenVector | 12 | 3 | 12.1573 | [0.4201, 24.1492] | 0.2715 | 0.8287 | 0.9917 | 0.7430 | 0.9868 | 25.629% | 4,655.5 | 201.9 |

#### 1,024 px or more, raster originals

30 images.

| Engine | n | Failed | ΔE00 mean | 95% CI | ΔE00 median | SSIM mean | SSIM median | Edge F1 mean | Edge F1 median | Leak mean | Anchors median | KB median |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| VTracer | 30 | 0 | 3.8259 | [2.6665, 5.0894] | 3.5818 | 0.8869 | 0.9225 | 0.9079 | 0.9581 | 0.003% | 111,405.5 | 2,604.7 |
| ImageTracer.js | 30 | 1 | 4.7982 | [2.8004, 7.8712] | 2.7360 | 0.8421 | 0.9079 | 0.8781 | 0.9518 | 12.882% | 342,199.0 | 8,874.6 |
| AutoTrace, 16 colors | 30 | 1 | 11.5580 | [7.7891, 15.8857] | 7.8090 | 0.7442 | 0.7670 | 0.8335 | 0.9210 | 7.069% | 225,651.0 | 5,103.5 |
| OpenVector | 30 | 11 | 18.7405 | [11.2290, 26.5731] | 3.4944 | 0.6621 | 0.7018 | 0.5345 | 0.8107 | 40.759% | 4,105.0 | 190.0 |
| AutoTrace | 30 | 15 | 30.4368 | [24.1004, 36.5228] | 41.0577 | 0.4562 | 0.3332 | 0.3112 | 0.0004 | 52.875% | 17,528.0 | 99,636.5 |

## Head to head against OpenVector

| Engine | ΔE00 gap | 95% CI | OpenVector wins | Ties | Losses | SSIM gap | 95% CI | Edge F1 gap | 95% CI |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| AutoTrace | +5.4722 | [-3.2628, 14.1889] | 26 | 6 | 10 | -0.1279 | [-0.2367, -0.0175] | -0.1302 | [-0.2999, 0.0439] |
| AutoTrace, 16 colors | -8.2525 | [-16.3561, -0.3045] | 28 | 0 | 14 | +0.0926 | [-0.0099, 0.1944] | +0.2710 | [0.1247, 0.4196] |
| ImageTracer.js | -12.9351 | [-20.0431, -6.1161] | 26 | 0 | 16 | +0.1642 | [0.0700, 0.2553] | +0.2957 | [0.1492, 0.4422] |
| VTracer | -13.8068 | [-20.6606, -7.3032] | 23 | 0 | 19 | +0.1977 | [0.1178, 0.2814] | +0.3291 | [0.1987, 0.4640] |

Each gap is the other engine minus OpenVector, averaged over the same images (paired). A positive ΔE00 gap, or a negative SSIM or edge F1 gap, favors OpenVector. When the 95% bootstrap interval includes zero, the set cannot tell the two apart on that metric. Wins, ties and losses compare ΔE00 per image at four decimals.

## Leaders by category

| Category | Lowest ΔE00 | Highest SSIM | Highest edge F1 | Lowest leak |
|---|---|---|---|---|
| All images | VTracer (3.0528) | VTracer (0.9074) | VTracer (0.9232) | VTracer (0.002%) |
| Flat logos and marks | AutoTrace, 16 colors (1.2827) | VTracer (0.9468) | VTracer (0.9659) | VTracer (0.000%) |
| Line art and engravings | VTracer (4.4250) | VTracer (0.8208) | VTracer (0.9664) | VTracer (0.000%) |
| Flat illustration | VTracer (0.9490) | VTracer (0.9705) | VTracer (0.9569) | VTracer (0.000%) |
| UI screenshots and diagrams | ImageTracer.js (2.6679) | ImageTracer.js (0.9410) | ImageTracer.js (0.9758) | AutoTrace (0.000%) |
| Posters with text | VTracer (1.9292) | VTracer (0.9316) | VTracer (0.9628) | VTracer (0.000%) |
| Photos | OpenVector (3.1363) | ImageTracer.js (0.8066) | VTracer (0.7533) | VTracer (0.000%) |
| Transparent-background art | OpenVector (0.4256) | OpenVector (0.9765) | OpenVector (0.9523) | VTracer (0.015%) |

The engine with the best mean on each metric, among the color engines.

## By category

### Flat logos and marks

| Engine | n | ΔE00 mean | ΔE00 median | SSIM mean | SSIM median | Edge F1 mean | Edge F1 median | Leak mean | Anchors median |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| AutoTrace, 16 colors | 6 | 1.2827 | 1.1234 | 0.9333 | 0.9495 | 0.9510 | 0.9776 | 1.238% | 104,778.5 |
| VTracer | 6 | 1.2909 | 1.4216 | 0.9468 | 0.9543 | 0.9659 | 0.9833 | 0.000% | 6,856.0 |
| ImageTracer.js | 6 | 1.8653 | 1.0508 | 0.9430 | 0.9640 | 0.9395 | 0.9847 | 2.277% | 19,630.5 |
| AutoTrace | 6 | 2.5886 | 1.5878 | 0.8890 | 0.9314 | 0.9199 | 0.9677 | 4.751% | 240,792.0 |
| OpenVector | 6 | 15.7792 | 0.2856 | 0.7574 | 0.9917 | 0.6650 | 0.9949 | 34.083% | 711.5 |

### Line art and engravings

| Engine | n | ΔE00 mean | ΔE00 median | SSIM mean | SSIM median | Edge F1 mean | Edge F1 median | Leak mean | Anchors median |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| VTracer | 6 | 4.4250 | 3.7653 | 0.8208 | 0.8489 | 0.9664 | 0.9644 | 0.000% | 843,201.5 |
| ImageTracer.js | 6 | 11.8498 | 4.9744 | 0.5907 | 0.6699 | 0.7880 | 0.9508 | 41.723% | 1,207,184.0 |
| AutoTrace, 16 colors | 6 | 14.6109 | 8.8477 | 0.5487 | 0.6271 | 0.7562 | 0.9210 | 23.471% | 2,240,829.0 |
| OpenVector | 6 | 26.3931 | 26.4032 | 0.5318 | 0.5623 | 0.4780 | 0.4548 | 56.277% | 60,057.0 |
| AutoTrace | 6 | 37.2660 | 43.3156 | 0.3003 | 0.2621 | 0.1282 | 0.0000 | 83.383% | 0.0 |

### Flat illustration

| Engine | n | ΔE00 mean | ΔE00 median | SSIM mean | SSIM median | Edge F1 mean | Edge F1 median | Leak mean | Anchors median |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| VTracer | 6 | 0.9490 | 0.8979 | 0.9705 | 0.9725 | 0.9569 | 0.9803 | 0.000% | 9,208.0 |
| AutoTrace, 16 colors | 6 | 1.1767 | 1.0253 | 0.9615 | 0.9627 | 0.9366 | 0.9493 | 0.319% | 54,434.5 |
| AutoTrace | 6 | 1.5503 | 1.1875 | 0.9030 | 0.9235 | 0.7714 | 0.8754 | 0.507% | 195,672.5 |
| ImageTracer.js | 6 | 1.6147 | 1.4707 | 0.9642 | 0.9689 | 0.8984 | 0.8918 | 1.333% | 16,604.5 |
| OpenVector | 6 | 8.5354 | 0.2661 | 0.8999 | 0.9881 | 0.8211 | 0.9827 | 17.176% | 6,102.0 |

### UI screenshots and diagrams

| Engine | n | ΔE00 mean | ΔE00 median | SSIM mean | SSIM median | Edge F1 mean | Edge F1 median | Leak mean | Anchors median |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| ImageTracer.js | 6 | 2.6679 | 2.0836 | 0.9410 | 0.9581 | 0.9758 | 0.9754 | 3.503% | 140,815.0 |
| VTracer | 6 | 3.2060 | 2.3301 | 0.9281 | 0.9544 | 0.9459 | 0.9713 | 0.000% | 72,981.0 |
| AutoTrace | 6 | 5.2628 | 4.7444 | 0.8384 | 0.8659 | 0.7751 | 0.7802 | 0.000% | 855,339.5 |
| AutoTrace, 16 colors | 6 | 5.5113 | 5.2062 | 0.8969 | 0.9286 | 0.9689 | 0.9699 | 0.000% | 152,692.0 |
| OpenVector | 6 | 31.6364 | 44.0113 | 0.5847 | 0.4530 | 0.3274 | 0.0000 | 66.735% | 0.0 |

### Posters with text

| Engine | n | ΔE00 mean | ΔE00 median | SSIM mean | SSIM median | Edge F1 mean | Edge F1 median | Leak mean | Anchors median |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| VTracer | 6 | 1.9292 | 1.9963 | 0.9316 | 0.9397 | 0.9628 | 0.9651 | 0.000% | 191,095.0 |
| ImageTracer.js | 6 | 2.3288 | 2.1348 | 0.9067 | 0.9036 | 0.9437 | 0.9528 | 5.457% | 598,252.0 |
| AutoTrace, 16 colors | 6 | 2.8264 | 2.5895 | 0.8922 | 0.9044 | 0.8905 | 0.9002 | 0.627% | 249,297.5 |
| OpenVector | 6 | 32.1110 | 46.3763 | 0.5155 | 0.3472 | 0.2909 | 0.0000 | 68.120% | 0.0 |
| AutoTrace | 6 | 41.6234 | 47.2634 | 0.3351 | 0.3332 | 0.0232 | 0.0000 | 89.997% | 0.0 |

### Photos

| Engine | n | ΔE00 mean | ΔE00 median | SSIM mean | SSIM median | Edge F1 mean | Edge F1 median | Leak mean | Anchors median |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| OpenVector | 6 | 3.1363 | 3.0335 | 0.7020 | 0.7001 | 0.6240 | 0.7159 | 10.633% | 90,457.0 |
| ImageTracer.js | 6 | 5.5248 | 4.4554 | 0.8066 | 0.8016 | 0.7310 | 0.8584 | 9.861% | 637,431.0 |
| VTracer | 6 | 7.7435 | 6.4748 | 0.7980 | 0.8211 | 0.7533 | 0.8424 | 0.000% | 426,966.0 |
| AutoTrace, 16 colors | 6 | 8.1460 | 7.7222 | 0.6774 | 0.6650 | 0.6761 | 0.7639 | 11.210% | 574,624.0 |
| AutoTrace | 6 | 37.4906 | 41.4682 | 0.2025 | 0.2186 | 0.0001 | 0.0000 | 90.958% | 0.0 |

### Transparent-background art

| Engine | n | ΔE00 mean | ΔE00 median | SSIM mean | SSIM median | Edge F1 mean | Edge F1 median | Leak mean | Anchors median |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| OpenVector | 6 | 0.4256 | 0.2600 | 0.9765 | 0.9890 | 0.9523 | 0.9997 | 2.029% | 2,426.5 |
| ImageTracer.js | 6 | 1.6200 | 1.7654 | 0.9654 | 0.9792 | 0.9520 | 0.9678 | 3.869% | 9,975.5 |
| VTracer | 6 | 1.8257 | 0.4768 | 0.9561 | 0.9742 | 0.9113 | 0.9330 | 0.015% | 3,289.0 |
| AutoTrace, 16 colors | 6 | 26.6955 | 25.7373 | 0.7059 | 0.7145 | 0.8760 | 0.9168 | 0.035% | 51,280.0 |
| AutoTrace | 6 | 30.5409 | 29.1397 | 0.6045 | 0.6287 | 0.6291 | 0.8954 | 0.035% | 75,382.5 |

## Black and white subset

| Engine | n | ΔE00 on white | ΔE00 on black | SSIM on white | Edge F1 on white | Anchors median | KB median |
|---|---:|---:|---:|---:|---:|---:|---:|
| VTracer | 6 | 4.4250 | 4.4250 | 0.8208 | 0.9664 | 843,201.5 | 18,638.9 |
| OpenVector | 6 | 10.2129 | 42.5732 | 0.6976 | 0.4860 | 60,057.0 | 2,921.6 |
| Potrace | 6 | 10.7575 | 65.1013 | 0.7215 | 0.9187 | 74,399.0 | 1,324.6 |
| ImageTracer.js | 6 | 12.0116 | 11.6879 | 0.6519 | 0.8136 | 1,207,184.0 | 58,265.8 |
| AutoTrace, 16 colors | 6 | 14.6115 | 14.6103 | 0.5598 | 0.7623 | 2,240,829.0 | 78,894.0 |
| AutoTrace | 6 | 24.9336 | 49.5985 | 0.4512 | 0.1283 | 0.0 | 257,282.1 |

The line art images, with the black-and-white engines next to the color ones. A black-and-white tracer draws ink and leaves the paper clear by design, so it is ranked on white; the black column shows what that costs on a dark page.

## White against black on transparent sources

| Engine | n | ΔE00 on white | ΔE00 on black | Leak mean |
|---|---:|---:|---:|---:|
| OpenVector | 6 | 0.4294 | 0.4219 | 2.029% |
| ImageTracer.js | 6 | 1.6231 | 1.6169 | 3.869% |
| VTracer | 6 | 1.8240 | 1.8275 | 0.015% |
| AutoTrace, 16 colors | 6 | 1.3294 | 52.0616 | 0.035% |
| AutoTrace | 6 | 5.0043 | 56.0774 | 0.035% |

An engine that paints an opaque background behind transparent art looks fine on a page of that color and wrong on any other. The gap between the two columns is that cost.

## Quality against anchor points

| Engine | Anchors median | KB median | ΔE00 mean | Edge F1 mean | On the frontier |
|---|---:|---:|---:|---:|---:|
| OpenVector | 4,655.5 | 201.9 | 16.8596 | 0.5941 | yes |
| VTracer | 65,056.0 | 1,436.7 | 3.0528 | 0.9232 | yes |
| AutoTrace | 114,947.5 | 44,350.1 | 22.3318 | 0.4639 | no |
| ImageTracer.js | 117,054.0 | 3,447.3 | 3.9245 | 0.8898 | no |
| AutoTrace, 16 colors | 155,970.5 | 3,583.9 | 8.6071 | 0.8650 | no |

An engine is on the frontier when no other engine has both fewer anchor points and lower mean ΔE00. Fewer anchors make an SVG smaller and easier to edit, so low error bought with many times the anchors is a different trade, not a plain win. [viewer.html](viewer.html) plots this per category.

## Where OpenVector loses

OpenVector has the lowest ΔE00 on 23 of 42 images. The largest gaps to the best other engine:

| Image | Category | OpenVector ΔE00 | Best other | Its ΔE00 | Gap |
|---|---|---:|---:|---:|---:|
| line-patent-tent | lineart | 49.8968 | ImageTracer.js | 0.7202 | +49.1766 |
| ui-europa-clipper | ui | 49.5716 | VTracer | 1.0261 | +48.5455 |
| art-tank | illustration | 48.9484 | AutoTrace, 16 colors | 0.6086 | +48.3398 |
| ui-llnl-energy-flow | ui | 48.1753 | AutoTrace | 0.7840 | +47.3913 |
| poster-noah | poster | 49.1121 | VTracer | 2.1706 | +46.9415 |
| poster-toy-sale | poster | 48.0492 | VTracer | 1.3996 | +46.6496 |
| poster-five-and-dime | poster | 47.4969 | VTracer | 1.9529 | +45.5440 |
| logo-great-seal | logo | 47.5240 | VTracer | 2.4703 | +45.0537 |
| logo-nps-arrowhead | logo | 46.4732 | ImageTracer.js | 1.4719 | +45.0013 |
| line-arbo-yule-log | lineart | 47.4480 | VTracer | 3.5576 | +43.8904 |
| ui-antigenic-shift | ui | 47.5166 | ImageTracer.js | 4.3344 | +43.1822 |
| poster-puerto-rico | poster | 45.2557 | VTracer | 2.0761 | +43.1796 |

## Trace time

| Size | Engine | Traces | Timed out | p50 s | p90 s | Max s | p50 against OpenVector |
|---|---|---:|---:|---:|---:|---:|---:|
| 1,024 px or more | Potrace | 6 | 0 | 0.179 | 0.422 | 0.422 | 0.001× |
| 1,024 px or more | AutoTrace, 16 colors | 42 | 0 | 0.990 | 10.493 | 19.178 | 0.0056× |
| 1,024 px or more | AutoTrace | 42 | 0 | 5.068 | 39.456 | 70.282 | 0.029× |
| 1,024 px or more | VTracer | 42 | 0 | 5.366 | 54.726 | 220.514 | 0.031× |
| 1,024 px or more | ImageTracer.js | 42 | 0 | 5.478 | 15.219 | 62.801 | 0.031× |
| 1,024 px or more | OpenVector | 42 | 14 | 175.707 | 300.000 | 300.000 | 1.0× |

Wall-clock seconds one engine spent on one image, on the machine named under Run. p50 and p90 are nearest-rank percentiles over the images of the row. A trace stopped at the 300 s limit counts as 300 s, so a figure at the limit is a floor; a trace that failed another way has no time and is left out. The last column is the p50 divided by OpenVector's p50 on the same images, next to the seconds it comes from: a large ratio between two times of a few milliseconds is mostly start-up cost. Decoding the image and converting it to PNM for the engines that need it are not timed; starting a command-line engine's process is. The engines run in different runtimes (native, WebAssembly, JavaScript), so times are reported and not ranked.

## Failures

| Engine | Image | Status |
|---|---|---|
| OpenVector | logo-nps-arrowhead | timed out |
| OpenVector | logo-great-seal | timed out |
| OpenVector | art-tank | timed out |
| AutoTrace | line-therond-hall | SVG over 100 MB |
| AutoTrace | line-arbo-yule-log | SVG over 100 MB |
| OpenVector | line-arbo-yule-log | timed out |
| AutoTrace | line-cranach-fall | SVG over 100 MB |
| AutoTrace, 16 colors | line-cranach-fall | SVG over 100 MB |
| ImageTracer.js | line-cranach-fall | SVG over 100 MB |
| AutoTrace | line-amman-geschlechterbuch | SVG over 100 MB |
| OpenVector | line-patent-tent | timed out |
| AutoTrace | line-millet-portrait | SVG over 100 MB |
| OpenVector | line-millet-portrait | timed out |
| OpenVector | ui-typst | timed out |
| OpenVector | ui-antigenic-shift | timed out |
| OpenVector | ui-europa-clipper | timed out |
| OpenVector | ui-llnl-energy-flow | timed out |
| AutoTrace | poster-motherhood | SVG over 100 MB |
| AutoTrace | poster-five-and-dime | SVG over 100 MB |
| OpenVector | poster-five-and-dime | timed out |
| AutoTrace | poster-toy-sale | SVG over 100 MB |
| OpenVector | poster-toy-sale | timed out |
| AutoTrace | poster-noah | SVG over 100 MB |
| OpenVector | poster-noah | timed out |
| AutoTrace | poster-puerto-rico | SVG over 100 MB |
| OpenVector | poster-puerto-rico | timed out |
| AutoTrace | photo-wilderness | SVG over 100 MB |
| AutoTrace | photo-iss-earth | SVG over 100 MB |
| AutoTrace | photo-squirrel | SVG over 100 MB |
| AutoTrace | photo-central-park | SVG over 100 MB |
| AutoTrace | photo-luxembourg-city-hall | SVG over 100 MB |
