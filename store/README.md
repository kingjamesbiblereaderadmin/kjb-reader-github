# Store assets: App Store Connect screenshots and promo frames

Everything we used to fill the App Store Connect listings for the two shipping
Apple apps, kept here so the sets can be rebuilt without the original tooling.

- **KJB Reader (main app)** - `com.kingjamesbiblereader.twa`
- **KJB Reader - SidePanel** - the Safari/Chrome/Edge/Firefox extension app

Two kinds of asset live here:

| Folder | What it is |
| --- | --- |
| `asc/` | The exact files uploaded to App Store Connect, per app and per display class |
| `promos/` | The framed marketing variants (gradient canvas, device framing, copy) |
| `capture/` | The scripts that produce the raw captures and the framed canvases |

## asc/ - what was uploaded

These are the upload-ready files. Nothing here is resized or re-encoded; ASC
takes them as-is.

```
asc/main-app/ios-iPhone 6.5in (1284x2778)/        7 shots, portrait
asc/main-app/ios-iPad 13in (2064x2752)/           7 shots, portrait
asc/main-app/macos-Desktop (1280x800)/           10 shots, landscape
asc/sidepanel/ios-iPhone 6.1in (1179x2556)/       5 shots, portrait
asc/sidepanel/ios-iPhone 6.5in (1242x2688 + 1284x2778)/  5 shots, portrait
asc/sidepanel/ios-iPad 13in (2752x2064)/          6 shots, landscape
asc/sidepanel/macos-Desktop (2880x1800)/          5 shots, landscape
```

The main-app set was captured from the live site by `capture/asc-screenshots.cjs`
(Playwright, real Chromium, logged out, with the incognito-quota spoof and the
`kjb-is-installed` / `kjb-has-visited-app` localStorage flags). The two read
screens use the OpenDyslexic accessibility font in column mode, set through
`kjb-a11y-font=dyslexic` and `kjb-column=true`.

The sidepanel set was captured by hand from the installed extension in real
browsers and on real devices, so it cannot be reproduced by a script. The files
are the source of truth.

## promos/ - the framed sets

Bespoke compositions on a shared canvas treatment, not a single template. Each
folder holds one complete set at one ASC size:

```
promos/main-app/iphone-duo-2034x1398/            18 files (9 framed + 9 device-only)
promos/main-app/iphone-landscape-2556x1179-v4/   10 files
promos/main-app/ipad-2732x2048/                  10 files
promos/main-app/mac-2880x1800/                   10 files
promos/main-app/play-1024x1707/                   3 files (Play Store format)
promos/sidepanel/ipad-2732x2048/                  6 files
promos/sidepanel/iphone-portrait-1179x2556/       3 files
promos/sidepanel/iphone-landscape-2556x1179/      3 files
promos/sidepanel/iphone-landscape-2556x1179-v3/   3 files
```

### Canvas treatment

Measured off the shipped frames, so a rebuild matches:

- Background: vertical linear gradient, `#1F0C13` at the top edge to `#5E202B`
  at the bottom edge, no texture, no vignette.
- Screenshot: dropped in whole, never stretched, with rounded corners and a soft
  drop shadow. Corner radius and inset vary per set (they were drawn per size).
- `main-app/iphone-duo-2034x1398` also carries the marketing copy block:
  "KJB Reader", "Read the KJB with advanced search and offline reading.",
  "Install today!", "iPhone - iPad - macOS", "kingjamesbiblereader.com".

`capture/frame.py` implements that canvas treatment with configurable placement,
so a new set can be composed at any size instead of redrawing by hand.

## Sizes App Store Connect accepts

Verified against Apple's specifications and the current ASC UI in December 2026.
One set per platform, landscape unless noted.

| Platform | Accepted sizes | Notes |
| --- | --- | --- |
| iPhone 6.3" (Dynamic Island, medium) | 1206x2622, 1179x2556 | **Required** class for iPhone apps |
| iPhone 6.9" (Dynamic Island, large) | 1320x2868, 1290x2796, 1260x2736 | Optional |
| iPhone 6.5" (Face ID, large) | 1284x2778, 1242x2688 | Optional, what we shipped |
| iPhone Duo closed | 1398x2034 / 2034x1398 | Required from April 2027 |
| iPhone Duo open | 2007x2853 / 2853x2007 | Required from April 2027 |
| iPad 13" | 2064x2752 / 2752x2064 | Required if the app runs on iPad |
| Mac | 2880x1800, 2560x1600, 1440x900, 1280x800 | 16:10 only |
| Apple TV | 1920x1080, 3840x2160 | Landscape only |
| Apple Vision Pro | 3840x2160 | Landscape only, the single accepted size |
| Apple Watch Ultra 3 | 422x514 | |
| Apple Watch Ultra 2 / Ultra | 410x502 | |
| Apple Watch Series 11 / 10 | 416x496 | |
| Apple Watch Series 9 / 8 / 7 | 396x484 | |
| Apple Watch Series 6 / 5 / 4 / SE | 368x448 | |
| Apple Watch Series 3 | 312x390 | |

`capture/sizes.json` has the same table in machine-readable form.

## Regenerating a set

1. Build and serve the app you want to shoot, or point the capture at the live
   site. `capture/asc-screenshots.cjs` is the main-app recipe: it drives Playwright
   Chromium at logical viewport sizes with a matching `deviceScaleFactor`, waits
   for `window.kjbSplashDone`, then screenshots.
2. Set the app state you want in the shot before the first paint
   (`kjb-is-installed`, `kjb-has-visited-app`, `kjb-a11y-font`, `kjb-column`).
   These all live in localStorage and must go in through `context.addInitScript`.
3. Capture at the accepted size for the platform, not at a device size and then
   upscale.
4. Frame it if the platform needs copy or a device silhouette:
   `python3 capture/frame.py --canvas 3840x2160 --shot raw.png --out framed.png`.
5. Upload through ASC directly, or with fastlane `deliver` from
   `fastlane/screenshots`.

### When adding Vision Pro, Apple TV or Watch

- **Vision Pro** - one size, 3840x2160, landscape. The app already has a
  `ios/Vision` target; shoot the real visionOS simulator, not the web app, since
  the spatial layout is what the listing is selling.
- **Apple TV** - 1920x1080 or 3840x2160, landscape only. Shoot from the `ios/TV`
  target in the tvOS simulator; the TV UI is its own layout with the
  Navigate / Listen / Text panels.
- **Apple Watch** - pick the size for the newest supported model and use it for
  every localization (416x496 for Series 11/10, 422x514 for Ultra 3). The watch
  reader is a single scrolling column with the player pinned in a footer strip,
  so shots need to show the text and the player together.

Everything above assumes ASC still lists the same classes. Re-check the sizes at
upload time: Apple changed the required iPhone class to 6.3" and added the Duo
slots in 2026, so this table is a snapshot, not a contract.

### Apple TV home layout

`asc/tv-home-1920x1080/01-home.png` and `asc/tv-home-3840x2160/01-home.png` are
the Apple TV listing's home layout: the app icon inside a television with the
feature list beside it, drawn by `scripts/make-tv-icon.py`'s shelf() on the blue
wash. The dock icon and the tvOS App Store icon stay the plain main app icon.

## TV and Watch promos

`promos/apple-tv-3840x2160/` (11) and `promos/apple-watch-416x496/` + `promos/apple-watch-422x514/` (10 each) are the ASC-ready TV and Watch screenshots. The manual workflow `.github/workflows/asc-tv-watch-screenshots.yml` uploads them with fastlane deliver. Re-check the ASC sizes at upload time.

## headers/, frames/, raw/ - the editable sources

Everything needed to re-cut or re-letter the store art outside this repo:

| Folder | What it is |
| --- | --- |
| `headers/` | The main app's wide header (`header-3840x1646.png`) and its search image (`search-3840x2560.png`), the app's own art with no browser chrome, at full size - open them in any editor |
| `frames/` | The reusable frame canvases: `tv-1920x1080.png` and `watch-416x496.png`, the gradient canvas with the copy already placed, ready for a shot to be dropped in |
| `raw/` | The raw captures the headers were built from (`raw/new-screenshots/`), at their device sizes, so a frame can be re-composed rather than re-captured |
| `capture/fonts/` | `LiberationSerif-Regular.ttf`, the serif used for every headline, with its licence. `frame.py` now takes it from here first, so the lettering is identical wherever the script runs |

To edit: open the PNG in Photoshop, Affinity, Figma or GIMP at its own size and
paint - the frames are flat canvases, so a change is a paint-over and a new shot is a
paste. GitHub shows every one of them in place; the files themselves are edited in an
editor after a clone or download, since GitHub cannot paint a binary image.

To rebuild from a raw capture:

    python3 capture/frame.py --canvas 1920x1080 --shot raw/new-screenshots/gospel.png --out framed.png
    python3 capture/frame.py --canvas 416x496 --shot raw/new-screenshots/gospel.png --out watch.png --fit contain --inset 0.06

`--fit` picks how the shot meets the canvas: `contain` (default) keeps all of it,
`cover` fills and centre-crops, `stretch` fills exactly.

## The browser extension's store art

The extension's own images are not here: they live with the extension, in
`kingjamesbiblereaderadmin/kjb-reader-extension` under `store-assets/` - the
per-browser headers at 3840x1646, the Chrome, Edge, Firefox, Opera and AMO install
banners, the 2560x1600 master promos and the icons, all as plain files rather than
Git LFS pointers, so they open on GitHub and can be edited. Its App Store
screenshots stay here in `asc/sidepanel/` and `promos/sidepanel/`, because the
extension app ships alongside the main app.
