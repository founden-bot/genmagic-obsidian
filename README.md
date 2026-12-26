# GenMagic for Obsidian

Put AI images, short videos, music (Google Lyria 4), voiceovers, and multi-item batches into your notes with [GenMagic](https://genmagic.co/?utm_source=obsidian&utm_medium=readme): 470+ models (Veo 3.1, Seedance 2.6, Meta Muse Video 2, Wan 3.0, FLUX 3.1, Nano Banana 3, Lyria 4 and more), each with its live price shown before you generate.

## Commands

- **Generate image**: write a prompt (the selected text starts it), pick a model and a shape, and the image is saved to your attachments folder and embedded at the cursor.
- **Generate short video**: the same for a short clip (clips take one to a few minutes; a notice shows the progress).
- **Generate music**: compose an original song or soundtrack (such as Google Lyria 4 at $0.15/song) and embed it inline.
- **Generate batch (images or videos) from lines**: turn a bulleted or numbered storyboard list in your note into up to 12 images/videos on pay-as-you-go ($5+ packs), or up to 100 items on a Monthly Plan (Pro $18/mo = $20 credit + 100-item batches), with a $0 dry-run price check and optional USD budget cap before generating.
- **Read selection or note aloud**: the selection, or the whole note without its frontmatter, code and link targets, read by the voice you choose, saved as audio and embedded at the cursor (Obsidian plays it inline).

There is also a ribbon button for Generate image. No hotkeys are set; add your own in Settings, Hotkeys.

## Account and cost

**This plugin needs a GenMagic account, and generating costs money.** Sign in with GenMagic in the plugin's settings (it opens genmagic.co in your browser; you can create a free account there, and new verified accounts get a small starter credit), or paste an API key from your GenMagic account. After the starter credit you pay per result from your GenMagic balance, with no subscription; every model's price is listed in the plugin and at [genmagic.co/models](https://genmagic.co/models). The plugin itself is free and open source (MIT).

## Privacy and network use

- The plugin talks only to `https://genmagic.co` (the API, the model list and sign-in) and downloads the file GenMagic returns from GenMagic's media storage.
- It sends the prompt you write, or the text you choose to have read aloud, and nothing else from your vault. The resulting file is saved in your vault.
- Signing in creates a key named "Obsidian connector" on your GenMagic account, which you can revoke there at any time; the plugin keeps it in its settings in this vault. No telemetry is collected.
- GenMagic's privacy policy: https://genmagic.co/legal/privacy; terms: https://genmagic.co/legal/terms.

## Support

hello@genmagic.co

## Development

`npm install`, then `npm run build` (type-check and bundle into `main.js`). `test/live.ts` checks the network layer against the live API without spending (`npx esbuild test/live.ts --bundle --platform=node --format=esm --alias:obsidian=./test/obsidian-mock.ts --outfile=test/live.mjs && node test/live.mjs`).

Release (Obsidian's process): a public GitHub repository with this folder, a GitHub release whose tag is the version in `manifest.json` (no `v`) with `main.js`, `manifest.json` and `styles.css` attached, then a pull request to `obsidianmd/obsidian-releases` adding to `community-plugins.json`:

```json
{ "id": "genmagic", "name": "GenMagic", "author": "GenMagic", "description": "<manifest description>", "repo": "<owner>/genmagic-obsidian" }
```

Client header for API attribution: `X-GenMagic-Client: obsidian-plugin/1.1.0`.
