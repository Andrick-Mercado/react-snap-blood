# react-snap-blood

Prerenders a single-page app into static HTML with headless Chrome. This is
[react-snap](https://github.com/stereobooster/react-snap), rewritten in
[Blood](https://github.com/anomalyco/blood).

**All credit for the idea, the design and the settings goes to
[stereobooster](https://github.com/stereobooster) and the
[contributors of react-snap](https://github.com/stereobooster/react-snap/graphs/contributors).**
This project ports their work, with their test suite, to a program without Node.js, Puppeteer
or any npm package. It works with any framework, because it reads what the browser rendered.

It starts the Chrome that is installed, opens your build, follows its links and saves each page
as `index.html`. Your `reactSnap` settings work as they are.

## Use it in GitHub Actions

GitHub's Ubuntu runners have Chrome, so one step is enough:

```yaml
- name: Prerender
  uses: Andrick-Mercado/react-snap-blood@v0
  with:
    source: dist
    include: |
      /
      /about/
    waitFor: "#content"
    viewport: '{"width": 1440, "height": 900}'
```

Every [setting](#settings) is an input of the action, by the same name. Lists have one item on each
line, and `viewport`, `minifyHtml` and `puppeteer` are JSON. Settings can also stay in the
`reactSnap` object of a `package.json`, as with react-snap. An input goes before the same setting
there, and the file is not needed when the workflow has the settings.

It takes the place of a step such as `run: npx --yes react-snap@1.23.0`.

| Input | Default | |
| --- | --- | --- |
| `working-directory` | `.` | The directory to run in, with the `package.json` if there is one |
| `chrome-path` | | The Chrome to use, when it is not the installed one or `PUPPETEER_EXECUTABLE_PATH` |

### Versions

The part after `@` picks the version:

| | |
| --- | --- |
| `@v0.5.0` | Exactly that release |
| `@v0.5` | The newest 0.5 release, so fixes only |
| `@v0` | The newest 0 release |
| `@main`, or a commit | That code, built on each run, which takes about half a minute |

With a version tag, the action downloads the release's program and checks its SHA-256 sum. All
versions are on the [releases page](https://github.com/Andrick-Mercado/react-snap-blood/releases).

## Use it on your computer

Download `react-snap-linux-x64` from the
[releases](https://github.com/Andrick-Mercado/react-snap-blood/releases), or build it:

```sh
scripts/install-blood.sh                    # needs Clang 16 or later
~/.blood/bin/blood build --release -o react-snap
```

Then run `react-snap` in the directory of your `package.json`, after your build. It exits with 1
when a page fails or a script on a page throws.

## Settings

Settings go in the workflow, as [above](#use-it-in-github-actions), or in `package.json`, with
react-snap's names and defaults:

```json
{
  "reactSnap": {
    "source": "build",
    "include": ["/", "/about/"],
    "waitFor": 1000,
    "skipThirdPartyRequests": true,
    "puppeteerArgs": ["--no-sandbox"]
  }
}
```

| Setting | Default | |
| --- | --- | --- |
| `source`, `destination` | `build`, same as `source` | Where the site is, and where pages are saved |
| `include` | `["/"]` | Pages to start from |
| `crawl` | `true` | Follow links |
| `concurrency` | `4` | Pages that load at a time. Set without `maxOpenPages`, it limits the open pages too |
| `maxOpenPages` | `12` | Pages open at a time: one that only waits makes room for another if a processor is idle |
| `detectRest` | `true` | Save a page as soon as it has nothing left to do, and run its clock ahead when only timers are left. See [Make it faster](#make-it-faster) |
| `waitUntil` | `networkidle0` | When a page counts as loaded, by Puppeteer's names: no requests for half a second, or `networkidle2`, `load`, `domcontentloaded` |
| `port` | `45678` | Port of the built-in server. When it is not set and 45678 is taken, any free port |
| `externalServer` | `false` | Use a server you run on that port |
| `publicPath` | path of `homepage` | Path the site is served under. `PUBLIC_URL` goes before `homepage` |
| `waitFor` | `false` | After that, extra milliseconds to wait, or a CSS selector to wait for (30 seconds at most) |
| `viewport` | 480 by 850 | `width`, `height`, `deviceScaleFactor`, `isMobile` |
| `userAgent` | `ReactSnap` | |
| `headless` | `true` | |
| `puppeteerArgs` | `[]` | Arguments for Chrome |
| `puppeteerExecutablePath` | | Chrome to use |
| `puppeteerIgnoreHTTPSErrors` | `false` | |
| `puppeteer.cache` | `true` | Use the browser's cache |
| `saveAs` | `html` | Or `png`, `jpeg` |
| `minifyHtml` | on | `false`, or html-minifier options |
| `minifyCss` | on | `false` leaves CSS as it is |
| `inlineCss` | `false` | Inline the CSS that the page uses |
| `skipThirdPartyRequests` | `false` | Block requests to other sites |
| `preconnectThirdParty` | `true` | Add `<link rel="preconnect">` for other sites |
| `preloadImages` | `false` | Add `<link rel="preload">` for images |
| `cacheAjaxRequests` | `false` | Save JSON responses in `window.snapStore` |
| `http2PushManifest`, `ignoreForPreload` | `false`, `["service-worker.js"]` | Write `http2-push-manifest.json` |
| `fixWebpackChunksIssue` | detected | `CRA1`, `CRA2`, `Parcel` or `false` |
| `fixInsertRule` | `true` | Save CSS rules that scripts added |
| `removeBlobs` | `true` | Remove `blob:` stylesheets |
| `removeStyleTags`, `removeScriptTags`, `asyncScriptTags` | `false` | |

`window.snapSaveState` works too, and `navigator.userAgent` is still `ReactSnap` while prerendering.

## Make it faster

Most of a run would be waiting, so the program skips what it can:

- A page is saved at once when it is at rest: no request, timer, animation or other work is left
  that could still change it.
- When only timers are left, the page's clock runs ahead through the wait, `waitFor: 6000`
  included. If the timers set off something that takes real time, such as a request, the page gets
  that time.
- Pages that use workers, open sockets, frames of their own site, playing media or an animation that
  never ends, such as a canvas or smooth scrolling, cannot be known to be done. Those get the full
  wait. Service workers, IndexedDB, caches, sockets that do not connect and most embeds of other
  sites are followed to their end instead.
- CSS and Web Animations that end are played faster when nothing else is going on.
- When a job uses the action at a version tag, it fetches the program and reads Chrome into memory
  while the job's earlier steps run.

`detectRest: false` turns the first two off. The clock is also left alone where pages may share a
process: with less than 3.5 GB of memory, or with `--process-per-site`, `--single-process` or
`--renderer-process-limit` in `puppeteerArgs`.

For pages that get the full wait, the settings matter:

- **Use a selector for `waitFor`, not a time.** There `waitFor: 6000` costs six seconds a page. A
  selector for the page's content ends as soon as it is there, and fails the run if it never comes.
- **`waitUntil: load`, with a selector**, also skips the half second of quiet. Only do this when the
  selector shows up last: whatever a page fetches after it, such as images that replace a
  placeholder, can be missing. Compare the pages with those of a run without it.
- **`maxOpenPages`** helps little above 12. Lower it if memory is short, or if pages with much work
  of their own are saved too early.
- `concurrency` above 4 gave nothing on four processors, and lost late content on pages with heavy
  workers.

On four processors, with the pages the default settings give unless noted:

| | 40 generated pages | A Blazor site of 12 pages |
| --- | --- | --- |
| `waitFor: 6000` | | 5.2 s |
| No `waitFor` | 2.2 s | 5.1 s |
| No `waitFor`, `detectRest: false` | 5.7 s | |
| `waitFor` with a selector | | 5.0 s |
| The same and `waitUntil: load` | | 4.2 s, but one page kept a placeholder |

The same small app of 26 pages, with lazy-loaded pages and data from a JSON file, in several
frameworks, on four processors with default settings:

| | react-snap 1.23.0 | v0.4.0 | v0.5.0 |
| --- | --- | --- | --- |
| React | 9.2 s | 5.0 s | 2.6 s |
| Angular | 8.9 s | 3.4 s | 2.0 s |
| Svelte | 7.5 s | 4.0 s | 2.3 s |
| Vue | 8.8 s | 2.9 s | 2.2 s |
| React with a service worker | 8.8 s | 5.7 s | 2.7 s |
| React with Supabase | 8.9 s | 5.9 s | 2.7 s |
| React with an embed of another site | 8.9 s | 5.8 s | 3.0 s |

## Differences from react-snap 1.23

- `maxOpenPages`, `waitUntil` and `detectRest` are new.
- It uses the current Chrome in its new headless mode, not the Chromium of an old Puppeteer.
- `inlineCss` finds the used CSS itself, not with minimalcss. It corrects relative `url()`
  addresses, puts imported stylesheets in place of their `@import`, and leaves out the loadCSS
  polyfill, which current browsers do not need.
- Page errors show the browser's stack trace. `sourceMaps` has no effect.
- `minifyHtml` covers the common html-minifier options. An option it does not know gives a
  warning. Minified CSS keeps the order of its selectors and the form of its values.
- Pages with percent-encoded addresses are saved under their decoded names, as servers expect.
- Addresses of the same page, such as `/a` and `/a/`, are done once.
- With a `publicPath`, links outside it are not followed: they are another site's pages.
- A run that fails before it saves a page removes its `200.html`, so it can be run again.
- The built-in server listens on this machine only, and knows newer types such as WebAssembly.

## How it is built

Everything is Blood except two kinds of JavaScript. `src/page_script.blood` and
`src/rest_script.blood` hold what runs inside each page, because only a script can read or change a
page's DOM. `action/` holds what GitHub runs for the action, on its own Node.js 24.

| File | |
| --- | --- |
| `src/main.blood` | The command line, and one whole run |
| `src/options.blood` | Settings |
| `src/server.blood` | The static file server |
| `src/chrome.blood` | Starts Chrome and speaks the DevTools protocol over a pipe |
| `src/crawler.blood`, `page.blood`, `routes.blood` | The queue, the state of a page, and addresses |
| `src/html.blood`, `html_tokens.blood`, `css.blood` | The minifiers |

[bench](bench/README.md) compares its speed with the original's.

`blood test` runs everything. `src/snap_tests.blood` is react-snap's own test suite and needs
Chrome.

To release a version, set it in `package.blood` and `src/main.blood`, push to `main`, and run the
[Release workflow](https://github.com/Andrick-Mercado/react-snap-blood/actions/workflows/release.yml).

## License

[MIT](LICENSE), like react-snap, whose copyright notice is kept. The example sites in
`tests/examples` are react-snap's. The HTML minifier follows the rules of
[html-minifier](https://github.com/kangax/html-minifier) (MIT, Copyright (c) Juriy Zaytsev).
