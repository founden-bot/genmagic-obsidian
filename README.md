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

## Live Pay-As-You-Go Pricing (Dec 2026, No Subscription)

One non-expiring GenMagic balance ($0.50 free verified starter credit, top-ups from $5, $0 billed on failed renders) powers every model:

- **Video:** [from $0.037/clip](https://genmagic.co/pay-as-you-go-ai-video-generator) (Veo 3.1, Seedance 2.0 & 2.5, Wan 3.0, HappyWan, Grok Imagine, Runway Gen-4.5)
- **Images:** [from $0.01/image](https://genmagic.co/pay-as-you-go-ai-image-generator) (Nano Banana 3, GPT Image 2.6 Sunburst, FLUX 3, Seedream 5)
- **Vector SVG & Cutouts:** [Recraft Vector SVG API](https://genmagic.co/svg-api) (from $0.075/SVG, $0.12 for V4.1 Vector) and [Background Removal API](https://genmagic.co/background-removal-api) ($0.015/image)
- **Music:** [Google Lyria 4 ($0.15/song) & Lyria 3 ($0.12/song, $0.06/30s clip)](https://genmagic.co/pay-as-you-go/lyria)
- **Unified OpenAI-compatible API:** [Pay-as-you-go AI API](https://genmagic.co/pay-as-you-go-ai-api) (`GET https://genmagic.co/api/v1/models`)
## Monthly Plans & Team / Agency Volume Packs

- **Pay-as-you-go credit packs ($5 to $1,000):** non-expiring credit shared across all 450+ video, image, music, speech, and text models with instant VAT/tax-ID invoices at checkout ([pricing](https://genmagic.co/pricing#top-ups)).
- **Monthly Plans (+12% free credit every month + +12% on Auto Top-Up refills):** Pro ($18/mo for $20.16 credit), Studio ($49/mo for $54.88 credit), and Team & Agency ($149/mo for $166.88 credit), 60-day rollover, 1-click pause or cancel ([plans](https://genmagic.co/pricing#plans)).
- **Teams & Agencies:** up to 25 free seats sharing one prepaid credit balance on a single invoice ([agencies](https://genmagic.co/agencies)).

## Plans & Agency/Team Billing

Every model runs on one balance (pay-as-you-go top-ups from $5 that never expire, or Monthly & Annual API/Studio plans):

| Plan | Monthly | Annual (2 months free, 12 months upfront) | Perks |
| --- | --- | --- | --- |
| **Pro** | $18/mo ($20 credit) | $180/yr ($216 upfront credit) | +12% Auto Top-Up refills, VAT/tax-ID invoices |
| **Studio** | $49/mo ($55 credit) | **$490/yr ($588 upfront credit)** | Zero monthly reset on annual pool, up to 25 free team seats |
| **Team & Agency** | $149/mo ($167 credit) | **$1,490/yr ($1,788 upfront credit)** | Zero monthly reset on annual pool, up to 25 free team seats, white-label API |

- **Agencies & production studios:** [genmagic.co/agencies](https://genmagic.co/agencies)
- **White-label AI video & image API (unbranded outputs, `X-Cost-Cents` per-call headers):** [genmagic.co/white-label-ai-video-api](https://genmagic.co/white-label-ai-video-api)
- **Claude & Gemini Agent SDKs:** `npm install claude-agent-sdk-genmagic google-adk-genmagic` / `pip install google-adk-genmagic`
