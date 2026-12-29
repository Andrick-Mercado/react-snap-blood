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

## Result of 2026-12-29

[One run](https://github.com/Andrick-Mercado/react-snap-blood/actions/runs/52584629041) of the
workflow, 5 timed runs each, medians:

| Site | Original | Blood |
| --- | --- | --- |
| `medium` | 12.87 s | 13.00 s |
| `portfolio` | 32.84 s | 32.14 s |
| `portfolio-nowait` | 8.55 s | 8.37 s |
| Getting it onto a fresh runner (one run) | 11.9 s from npm | 0.4 s from a release, 12.7 s built from source |

Both spend nearly all their time waiting for Chrome and for `waitFor`, so the language makes
little difference to a run. `small` is left out: in that run the versions saved different pages,
which has been corrected since.
