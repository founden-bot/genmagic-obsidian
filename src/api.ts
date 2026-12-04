// GenMagic's public API as the plugin uses it (https://genmagic.co/developers). Every call goes through Obsidian's
// requestUrl (no CORS, works on desktop and mobile), carries the person's own GenMagic key and declares this plugin
// (X-GenMagic-Client), so prices, the credit gate, email verification, limits and the refusal words are the API's.

import { requestUrl, type RequestUrlResponse } from "obsidian";

export const SITE = "https://genmagic.co";
const API = `${SITE}/api/v1`;
export const CLIENT = "obsidian-plugin/1.0.0";

export type Kind = "image" | "video" | "speech";
export type Model = { id: string; name: string; price?: number; unit?: string };

/** A GenMagic page, tagged so visits from Obsidian are counted as Obsidian's. */
export const page = (path: string, campaign = "plugin") =>
	`${SITE}${path}${path.includes("?") ? "&" : "?"}utm_source=obsidian&utm_medium=plugin&utm_campaign=${campaign}`;

export const usd = (n: number) => (n < 0.1 ? `$${n.toFixed(3)}` : `$${n.toFixed(2)}`);

export class GenMagicError extends Error {
	constructor(
		message: string,
		readonly link?: { href: string; label: string },
		readonly signedOut = false,
	) {
		super(message);
	}
}

// Plain words for the API's error codes where its own message is written for developers, the page that fixes it,
// and whether the sign-in itself is gone.
const REFUSALS: Record<string, { text?: string; link?: { href: string; label: string }; signedOut?: true }> = {
	missing_api_key: { text: "Sign in to GenMagic first (Settings, GenMagic).", signedOut: true },
	invalid_api_key: { text: "Your GenMagic sign-in is no longer valid (it may have been revoked). Sign in again in Settings, GenMagic.", signedOut: true },
	email_verification_required: { text: "Verify your GenMagic account's email first, then try again.", link: { href: page("/verify-email", "verify"), label: "Verify your email" } },
	insufficient_credits: { link: { href: page("/pricing", "credit"), label: "Add credit" } },
};

function refusal(res: RequestUrlResponse, what: string): GenMagicError {
	let code = "";
	let message = "";
	try {
		const body = res.json as { error?: { code?: string; message?: string } };
		code = body?.error?.code ?? "";
		message = body?.error?.message ?? "";
	} catch {
		// not JSON: fall through to the status
	}
	const r = REFUSALS[code];
	return new GenMagicError(`GenMagic could not make the ${what}: ${r?.text ?? message ?? `status ${res.status}`}`.trim(), r?.link, r?.signedOut ?? false);
}

function headers(token: string, json = true): Record<string, string> {
	return { Authorization: `Bearer ${token}`, "X-GenMagic-Client": CLIENT, ...(json ? { "Content-Type": "application/json" } : {}) };
}

async function call(token: string, path: string, init: { method?: string; body?: unknown }, what: string): Promise<RequestUrlResponse> {
	let res: RequestUrlResponse;
	try {
		res = await requestUrl({
			url: `${API}${path}`,
			method: init.method ?? "GET",
			headers: headers(token, init.body !== undefined),
			body: init.body === undefined ? undefined : JSON.stringify(init.body),
			throw: false,
		});
	} catch {
		throw new GenMagicError("Could not reach GenMagic. Check your connection and try again.");
	}
	if (res.status >= 400) throw refusal(res, what);
	return res;
}

/** GenMagic's models of one kind, cheapest first. Public: no sign-in needed. */
export async function loadModels(kind: Kind): Promise<Model[]> {
	const query = kind === "speech" ? "audio_kind=speech" : `category=${kind}`;
	const res = await requestUrl({ url: `${API}/models?${query}`, headers: { "X-GenMagic-Client": CLIENT }, throw: false });
	if (res.status >= 400) throw new GenMagicError("Could not load GenMagic's models. Check your connection.");
	const body = res.json as {
		data?: Array<{ id: string; name?: string; capabilities?: { text_to_video?: boolean }; pricing?: { est_per_generation_usd?: number; unit?: string } }>;
	};
	return (body.data ?? [])
		.filter((m) => kind !== "video" || m.capabilities?.text_to_video !== false)
		.map((m) => ({ id: m.id, name: (m.name ?? m.id).replace(/^[^:]+:\s*/, ""), price: m.pricing?.est_per_generation_usd, unit: m.pricing?.unit }))
		.sort((a, b) => (a.price ?? 99) - (b.price ?? 99));
}

/** The person's balance in dollars, or null when it cannot be read. Throws a signed-out error for a revoked key. */
export async function balance(token: string): Promise<number | null> {
	const res = await call(token, "/usage", {}, "balance check");
	const body = res.json as { balance_cents?: number; credits_remaining_cents?: number; balance_usd?: number };
	if (typeof body.balance_usd === "number") return body.balance_usd;
	const cents = body.balance_cents ?? body.credits_remaining_cents;
	return typeof cents === "number" ? cents / 100 : null;
}

export type Made = { bytes: ArrayBuffer; extension: string; costCents: number; balanceCents: number };

function metering(res: RequestUrlResponse): { costCents: number; balanceCents: number } {
	const n = (name: string) => {
		const raw = res.headers[name] ?? res.headers[name.toLowerCase()];
		const v = raw === undefined ? NaN : Number(raw);
		return Number.isFinite(v) ? v : -1;
	};
	return { costCents: n("X-Cost-Cents"), balanceCents: n("X-Credits-Remaining") };
}

function extensionOf(contentType: string | undefined, fallback: string): string {
	const t = (contentType ?? "").split(";")[0].trim();
	const known: Record<string, string> = {
		"image/png": "png",
		"image/jpeg": "jpg",
		"image/webp": "webp",
		"video/mp4": "mp4",
		"video/webm": "webm",
		"audio/mpeg": "mp3",
		"audio/mp3": "mp3",
		"audio/wav": "wav",
		"audio/x-wav": "wav",
		"audio/ogg": "ogg",
		"audio/aac": "aac",
		"audio/mp4": "m4a",
	};
	return known[t] ?? fallback;
}

async function download(url: string, fallback: string): Promise<{ bytes: ArrayBuffer; extension: string }> {
	if (url.startsWith("data:")) {
		const m = /^data:([^;,]*)(;base64)?,(.*)$/s.exec(url);
		if (!m) throw new GenMagicError("GenMagic answered with a file the plugin could not read.");
		const raw = m[2] ? Uint8Array.from(window.atob(m[3]), (c) => c.charCodeAt(0)) : new TextEncoder().encode(decodeURIComponent(m[3]));
		return { bytes: raw.buffer, extension: extensionOf(m[1], fallback) };
	}
	const res = await requestUrl({ url, throw: false });
	if (res.status >= 400) throw new GenMagicError("The file was made, but downloading it from GenMagic failed. Try again in a moment.");
	return { bytes: res.arrayBuffer, extension: extensionOf(res.headers["content-type"], fallback) };
}

export async function makeImage(token: string, input: { prompt: string; model: string; size: string }): Promise<Made> {
	const res = await call(token, "/images/generations", { method: "POST", body: { prompt: input.prompt, size: input.size, ...(input.model ? { model: input.model } : {}) } }, "image");
	const url = (res.json as { data?: Array<{ url?: string; b64_json?: string }> }).data?.[0];
	if (!url?.url && !url?.b64_json) throw new GenMagicError("GenMagic answered without an image. Try again in a moment.");
	const file = url.url ? await download(url.url, "png") : await download(`data:image/png;base64,${url.b64_json}`, "png");
	return { ...file, ...metering(res) };
}

export async function makeSpeech(token: string, input: { text: string; model: string; voice: string }): Promise<Made> {
	const res = await call(token, "/audio/speech", { method: "POST", body: { input: input.text, voice: input.voice, ...(input.model ? { model: input.model } : {}) } }, "audio");
	return { bytes: res.arrayBuffer, extension: extensionOf(res.headers["content-type"], "mp3"), ...metering(res) };
}

const VIDEO_POLL_MS = 6000;
const VIDEO_WAIT_MS = 8 * 60 * 1000;

/** Starts a clip, waits for it (videos take one to a few minutes) and downloads it. */
export async function makeVideo(token: string, input: { prompt: string; model: string; size: string }, onWait: (seconds: number) => void): Promise<Made> {
	const started = await call(token, "/videos", { method: "POST", body: { prompt: input.prompt, size: input.size, ...(input.model ? { model: input.model } : {}) } }, "video");
	const job = started.json as { id?: string; status?: string };
	if (!job.id) throw new GenMagicError("GenMagic did not start the video. Try again in a moment.");
	const t0 = Date.now();
	while (Date.now() - t0 < VIDEO_WAIT_MS) {
		await new Promise((r) => window.setTimeout(r, VIDEO_POLL_MS));
		onWait(Math.round((Date.now() - t0) / 1000));
		const res = await call(token, `/videos/${encodeURIComponent(job.id)}`, {}, "video");
		const v = res.json as { status?: string; error?: { message?: string }; url?: string; output?: { url?: string }; video_url?: string };
		if (v.status === "failed") throw new GenMagicError(`GenMagic could not make the video: ${v.error?.message ?? "the model failed"}. Failed clips are not charged.`);
		const url = v.url ?? v.output?.url ?? v.video_url;
		if (v.status === "completed" || url) {
			const contentUrl = url ?? `${API}/videos/${encodeURIComponent(job.id)}/content`;
			const file = url
				? await download(contentUrl, "mp4")
				: await (async () => {
						const c = await call(token, `/videos/${encodeURIComponent(job.id ?? "")}/content`, {}, "video");
						return { bytes: c.arrayBuffer, extension: extensionOf(c.headers["content-type"], "mp4") };
					})();
			return { ...file, ...metering(started) };
		}
	}
	throw new GenMagicError("The video is taking longer than usual. It will appear in your GenMagic library when it is ready.", { href: page("/app", "slow-video"), label: "Open GenMagic" });
}
