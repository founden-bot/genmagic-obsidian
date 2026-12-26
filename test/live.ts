// Live checks of the plugin's network layer (no spend): model lists, prompt parser, a refused key, and sign-in preparation.
(globalThis as any).window = { atob, btoa, crypto: globalThis.crypto, setTimeout };
import { loadModels, makeImage, estimateBatch, parseBatchPrompts, GenMagicError } from "../src/api";
import { prepareSignIn } from "../src/auth";
const out: string[] = [];
for (const k of ["image", "video", "speech", "music"] as const) {
	const m = await loadModels(k);
	out.push(`${k}: ${m.length} models, cheapest ${m[0]?.name} ${m[0]?.price}`);
	if (!m.length) throw new Error(`no ${k} models`);
}
const parsed = parseBatchPrompts("- Shot 1\n2. Shot 2\n\n* Shot 3");
if (parsed.length !== 3 || parsed[0] !== "Shot 1" || parsed[1] !== "Shot 2" || parsed[2] !== "Shot 3") {
	throw new Error(`unexpected parsed prompts: ${JSON.stringify(parsed)}`);
}
out.push(`batch parser: ${parsed.length} prompts ok`);
try {
	await makeImage("gm_live_invalidkeyfortest0000", { prompt: "test", model: "", size: "1024x1024" });
	throw new Error("expected a refusal");
} catch (e) {
	if (!(e instanceof GenMagicError) || !e.signedOut) throw e;
	out.push(`bad key: ${e.message}`);
}
try {
	await estimateBatch("gm_live_invalidkeyfortest0000", { type: "video", prompts: ["test clip"], model: "" });
	throw new Error("expected a batch refusal");
} catch (e) {
	if (!(e instanceof GenMagicError) || !e.signedOut) throw e;
	out.push(`bad batch key: ${e.message}`);
}
const p = await prepareSignIn();
if (!p.url.startsWith("https://genmagic.co/oauth/authorize?") || !p.clientId) throw new Error("sign-in not prepared");
out.push(`sign-in: ${p.url.slice(0, 70)}...`);
console.log(out.join("\n"));
