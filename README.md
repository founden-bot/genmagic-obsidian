# GenMagic for Obsidian

Put AI images, short videos and read-aloud audio into your notes with [GenMagic](https://genmagic.co/?utm_source=obsidian&utm_medium=readme): 60+ image models, 30+ video models (Veo 3.1, Seedance 2.5, Wan 3.0, Grok Imagine and more) and natural voices, each with its price shown before you generate.

## Commands

- **Generate image**: write a prompt (the selected text starts it), pick a model and a shape, and the image is saved to your attachments folder and embedded at the cursor.
- **Generate short video**: the same for a short clip (clips take one to a few minutes; a notice shows the progress).
- **Read selection or note aloud**: the selection, or the whole note without its frontmatter, code and link targets, read by the voice you choose, saved as audio and embedded at the cursor (Obsidian plays it inline).

There is also a ribbon button for Generate image. No hotkeys are set; add your own in Settings, Hotkeys.

## Account and cost

**This plugin needs a GenMagic account, and generating costs money.** Sign in with GenMagic in the plugin's settings (it opens genmagic.co in your browser; you can create a free account there, and new verified accounts get a small starter credit), or paste an API key from [genmagic.co/get-api-key](https://genmagic.co/get-api-key). After the starter credit you pay per result from your non-expiring GenMagic balance ([top-up packs from $5](https://genmagic.co/pricing#top-ups), no subscription); every model's price is listed in the plugin and at [genmagic.co/models](https://genmagic.co/models). The plugin itself is free and open source (MIT).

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

Client header for API attribution: `X-GenMagic-Client: obsidian-plugin/1.0.0`.

## Live Video & Image API Pricing

- Compare live per-second rates and calculate clip costs across Veo 3.1, Wan 3.0, HappyWan (45s), Seedance 2.5, Hailuo 3, and Runway Gen-4.5: https://genmagic.co/video-api
- Full API & MCP server documentation: https://genmagic.co/developers
