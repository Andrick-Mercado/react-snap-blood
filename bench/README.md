# Benchmark

Times react-snap-blood against the original `react-snap@1.23.0`, end to end: from starting the
command to its exit, on the same sites, with the same Chrome and the same settings.

In GitHub: run the **Benchmark** workflow from the Actions tab. The result is on the run's page.

On Linux, with Node.js 22 and Chrome:

```sh
scripts/get-react-snap.sh /tmp/react-snap
PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=1 npm install --prefix /tmp/original react-snap@1.23.0
node bench/bench.mjs --blood /tmp/react-snap --original /tmp/original/node_modules/react-snap/run.js
```

| Site | |
| --- | --- |
| `small` | The original's `many-pages` example |
| `medium` | A generated site of 40 pages |
| `portfolio` | The [portfolio site](https://github.com/Andrick-Mercado/Andrick-Mercado.github.io) with its own settings. Needs `--portfolio DIR`, which `unprerender.sh` makes |
| `portfolio-nowait` | The same without `waitFor`, which leaves the work of the tools and of Chrome |

`--runs N` sets the number of timed runs (5), `--only small,medium` picks sites, and `--setup` also
times getting each version onto a machine with empty caches.

How it measures:

- Each run gets a fresh copy of the site, made before the clock starts. The versions take turns.
- One run each comes first and is not timed. Memory is measured in that run, as the highest of ten
  samples a second, because sampling costs time.
- Processor time is that of the whole machine during the run, because Chrome's processes do not
  all report to the tool that started them. Run it on a machine that does nothing else.
- A run that fails stops the benchmark. Both versions have to save the same pages; if they do not,
  the report says which differ.
- The original is started directly, without `npx`, which adds its own start-up time.

## Results of 2026-12-29

One run of the workflow for each version, 5 timed runs each, medians. The original was timed again
beside each, on another runner:

| Site | [v0.1.0](https://github.com/Andrick-Mercado/react-snap-blood/actions/runs/52584629041) / original beside it | [Open more pages while others wait](https://github.com/Andrick-Mercado/react-snap-blood/actions/runs/52606216944) / original beside it |
| --- | --- | --- |
| `small` | not comparable: the versions saved different pages | 2.94 s / 3.80 s |
| `medium` | 13.00 s / 12.87 s | 7.16 s / 13.06 s |
| `portfolio` | 32.14 s / 32.84 s | 19.62 s / 33.67 s |
| `portfolio-nowait` | 8.37 s / 8.55 s | 7.95 s / 9.87 s |

Getting it onto a fresh runner took under a second from a release, 13 to 16 s built from source, and
5 to 12 s from npm for the original (one try in each run).

Nearly all the time goes to waiting for Chrome and for `waitFor`, so the gain comes from doing that
for more pages at once. It costs memory: 1715 MB at most with Chrome on `portfolio`, against 812 MB
for the original.
