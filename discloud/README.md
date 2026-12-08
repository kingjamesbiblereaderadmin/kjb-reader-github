# Recording runner

Voices the verses Base44 has not recorded yet and files them into the same clip
library the reader reads. It needs no integration credits: the app hands over the
queue, this container voices it, and `ttsBulk`'s `store` mode records the URLs.

## Deploy on Discloud

1. Upload this `discloud` folder as the app source (Node, start command
   `npm start`).
2. Set these environment variables in the Discloud panel:

| Variable | Value |
| --- | --- |
| `AZURE_KEY` | the Azure Speech key |
| `AZURE_REGION` | `southeastasia` |
| `VOICE` | `en-GB-RyanNeural` |
| `PUBLIC_URL` | the app's public address on Discloud, no trailing slash |
| `APP_URL` | `https://kingjamesbiblereader.base44.app` |
| `TTS_BULK_TOKEN` | the same value as the app's `TTS_BULK_TOKEN` secret |

3. Start it, then call it once:

```
curl "https://<your-discloud-address>/run?token=<TTS_BULK_TOKEN>"
```

It works through the queue in batches of 40 and returns a summary when it
finishes. `?limit=200` does part of the queue and stops. `/health` shows the
clip count and progress at any time.

## Why Discloud and not OneDrive

Two things the clips must do: play directly as an audio file in the reader, and
be downloadable by the app's word-timing pass. That pass only accepts files on
`base44.app`, `base44.com`, `wixstatic.com` and `discloud.dev`. OneDrive share
links are viewer pages behind a token, not direct files, and they throttle, so
they fail both tests. A `discloud.dev` address passes them as it stands.

To use another host later, add its domain to the allowlist in
`base44/shared/recordedWordTiming.ts` and point `PUBLIC_URL` at it.

## What happens to the audio afterwards

- The reader picks the clips up within an hour (the clip index is cached that
  long) and plays them exactly like a Base44-hosted one.
- The word-timing pass aligns them automatically; it accepts `discloud.dev`.
- Each book's downloadable bundle refreshes once every verse in that book is
  recorded, so a book finished here ships with the rest.

Discloud's disk is wiped on redeploy. Keep the container in place until the
bundles have refreshed, or the files it served will 404.
