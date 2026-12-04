// Sign in with GenMagic: OAuth 2.1 with PKCE against GenMagic's own authorization server, through its sign-in relay,
// the flow GenMagic's Framer, Photopea and Whop plugins use. The plugin registers as "Obsidian" with the relay
// (https://genmagic.co/api/oauth/relay) as its redirect, opens the sign-in page in the browser, and polls the relay
// with a random state until the person has signed in (or created an account) and allowed Obsidian. The relay hands
// back only an authorization code, which redeems only with the PKCE verifier that never left this plugin.
//
// The token is an ordinary GenMagic API key named "Obsidian connector" on the person's account page, where they can
// revoke it. The plugin keeps it in its own settings (data.json in this vault's plugin folder).

import { requestUrl } from "obsidian";
import { SITE } from "./api";

const RELAY = `${SITE}/api/oauth/relay`;
const POLL_MS = 2500;
const SIGN_IN_TTL_MS = 10 * 60 * 1000;

export type PendingSignIn = { url: string; clientId: string; verifier: string; state: string };

function b64url(bytes: Uint8Array): string {
	let s = "";
	for (const b of bytes) s += String.fromCharCode(b);
	return window.btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
const randomString = () => b64url(window.crypto.getRandomValues(new Uint8Array(32)));

function errorText(json: unknown, fallback: string): string {
	const d = json as { error_description?: string } | null;
	return d?.error_description ?? fallback;
}

export async function prepareSignIn(): Promise<PendingSignIn> {
	const res = await requestUrl({
		url: `${SITE}/api/oauth/register`,
		method: "POST",
		contentType: "application/json",
		body: JSON.stringify({ client_name: "Obsidian", redirect_uris: [RELAY], grant_types: ["authorization_code"], token_endpoint_auth_method: "none" }),
		throw: false,
	});
	const data = res.status < 400 ? (res.json as { client_id?: string }) : null;
	if (!data?.client_id) throw new Error(errorText(res.status < 500 ? safeJson(res) : null, `GenMagic answered with status ${res.status}.`));
	const verifier = randomString();
	const digest = await window.crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
	const challenge = b64url(new Uint8Array(digest));
	const state = randomString();
	const query = new URLSearchParams({
		response_type: "code",
		client_id: data.client_id,
		redirect_uri: RELAY,
		code_challenge: challenge,
		code_challenge_method: "S256",
		state,
		scope: "generate",
	});
	return { url: `${SITE}/oauth/authorize?${query.toString()}`, clientId: data.client_id, verifier, state };
}

function safeJson(res: { json: unknown }): unknown {
	try {
		return res.json;
	} catch {
		return null;
	}
}

/** Waits for the person to allow Obsidian on GenMagic's page, then returns the key. `cancelled()` stops it. */
export async function finishSignIn(p: PendingSignIn, cancelled: () => boolean): Promise<string> {
	const deadline = Date.now() + SIGN_IN_TTL_MS;
	while (Date.now() < deadline) {
		await new Promise((r) => window.setTimeout(r, POLL_MS));
		if (cancelled()) throw new Error("Signing in was cancelled.");
		let res;
		try {
			res = await requestUrl({ url: RELAY, method: "POST", contentType: "application/json", body: JSON.stringify({ state: p.state }), throw: false });
		} catch {
			continue; // a dropped connection while waiting: ask again on the next round
		}
		if (res.status === 202 || res.status >= 500) continue;
		const body = safeJson(res) as { code?: string } | null;
		if (res.status >= 400 || !body?.code) throw new Error(errorText(body, `GenMagic answered with status ${res.status}.`));
		const tokenRes = await requestUrl({
			url: `${SITE}/api/oauth/token`,
			method: "POST",
			contentType: "application/x-www-form-urlencoded",
			body: new URLSearchParams({ grant_type: "authorization_code", code: body.code, code_verifier: p.verifier, client_id: p.clientId, redirect_uri: RELAY }).toString(),
			throw: false,
		});
		const token = safeJson(tokenRes) as { access_token?: string } | null;
		if (tokenRes.status >= 400 || !token?.access_token) throw new Error(errorText(token, `GenMagic answered with status ${tokenRes.status}.`));
		return token.access_token;
	}
	throw new Error("The sign-in timed out. Start it again.");
}
