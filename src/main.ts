import { App, Editor, MarkdownView, Modal, Notice, Plugin, PluginSettingTab, Setting, TFile, normalizePath, type MarkdownFileInfo } from "obsidian";
import { balance, GenMagicError, loadModels, makeImage, makeSpeech, makeVideo, page, usd, type Kind, type Made, type Model } from "./api";
import { finishSignIn, prepareSignIn, type PendingSignIn } from "./auth";

// GenMagic for Obsidian. Three commands put AI media into the note being edited: an image or a short video from a
// prompt (the selection, if any, starts the prompt), and the selection or the whole note read aloud. Each file is
// saved where Obsidian puts attachments and embedded at the cursor. The person signs in with their own GenMagic
// account (./auth.ts) and pays per result from its balance; the prompt or the text goes to GenMagic to make the media,
// and nothing else leaves the vault.

interface Settings {
	token: string;
	imageModel: string;
	imageSize: string;
	videoModel: string;
	videoSize: string;
	speechModel: string;
	voice: string;
}

const DEFAULTS: Settings = {
	token: "",
	imageModel: "",
	imageSize: "1024x1024",
	videoModel: "",
	videoSize: "1280x720",
	speechModel: "openai/gpt-audio-mini",
	voice: "alloy",
};

const IMAGE_SIZES: Record<string, string> = { "1024x1024": "Square", "1792x1024": "Landscape", "1024x1792": "Portrait" };
const VIDEO_SIZES: Record<string, string> = { "1280x720": "Landscape (16:9)", "720x1280": "Portrait (9:16)", "720x720": "Square" };
const VOICES = ["alloy", "ash", "coral", "echo", "sage", "verse"];
/** Speech is made in one request; very long notes are read in their first part. */
const SPEECH_MAX_CHARS = 4000;

function linkFragment(text: string, link?: { href: string; label: string }): DocumentFragment {
	return createFragment((f) => {
		f.appendText(text);
		if (link) {
			f.appendText(" ");
			f.createEl("a", { text: link.label, href: link.href });
		}
	});
}

function slug(text: string): string {
	return (
		text
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, "-")
			.replace(/^-+|-+$/g, "")
			.slice(0, 40) || "genmagic"
	);
}

function stamp(): string {
	const d = new Date();
	const p = (n: number) => String(n).padStart(2, "0");
	return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

/** Markdown to plain words for reading aloud: no frontmatter, code, link targets or formatting marks. */
function speakable(markdown: string): string {
	return markdown
		.replace(/^---\n[\s\S]*?\n---\n?/, "")
		.replace(/```[\s\S]*?```/g, " ")
		.replace(/!\[\[[^\]]*\]\]|!\[[^\]]*\]\([^)]*\)/g, " ")
		.replace(/\[\[([^\]|]*\|)?([^\]]*)\]\]/g, "$2")
		.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
		.replace(/[#>*_`~|]/g, " ")
		.replace(/^\s*[-+]\s+/gm, "")
		.replace(/[ \t]+/g, " ")
		.replace(/\n{3,}/g, "\n\n")
		.trim();
}

export default class GenMagicPlugin extends Plugin {
	settings: Settings = { ...DEFAULTS };
	private models: Partial<Record<Kind, Model[]>> = {};

	async onload() {
		await this.loadSettings();
		this.addSettingTab(new GenMagicSettingTab(this.app, this));

		this.addCommand({
			id: "generate-image",
			name: "Generate image",
			editorCallback: (editor, view) => this.openPrompt("image", editor, view),
		});
		this.addCommand({
			id: "generate-video",
			name: "Generate short video",
			editorCallback: (editor, view) => this.openPrompt("video", editor, view),
		});
		this.addCommand({
			id: "read-aloud",
			name: "Read selection or note aloud",
			editorCallback: (editor, view) => void this.readAloud(editor, view),
		});
		this.addRibbonIcon("image-plus", "GenMagic: generate image", () => {
			const view = this.app.workspace.getActiveViewOfType(MarkdownView);
			if (!view) {
				new Notice("Open a note to add an image to it.");
				return;
			}
			this.openPrompt("image", view.editor, view);
		});
	}

	async loadSettings() {
		this.settings = Object.assign({}, DEFAULTS, (await this.loadData()) as Partial<Settings> | null);
	}

	async saveSettings() {
		await this.saveData(this.settings);
	}

	async modelsFor(kind: Kind): Promise<Model[]> {
		if (!this.models[kind]) this.models[kind] = await loadModels(kind);
		return this.models[kind] ?? [];
	}

	private needsSignIn(): boolean {
		if (this.settings.token) return false;
		new Notice(linkFragment("Sign in to GenMagic first: Settings, Community plugins, GenMagic.", { href: page("/get-api-key", "signin"), label: "Or get an API key" }), 8000);
		return true;
	}

	/** A GenMagic failure as a notice; a revoked sign-in is cleared so Settings shows Sign in again. */
	async report(e: unknown) {
		if (e instanceof GenMagicError) {
			if (e.signedOut) {
				this.settings.token = "";
				await this.saveSettings();
			}
			new Notice(linkFragment(e.message, e.link), 10000);
			return;
		}
		new Notice(`GenMagic: ${e instanceof Error ? e.message : String(e)}`, 10000);
	}

	openPrompt(kind: "image" | "video", editor: Editor, view: MarkdownView | MarkdownFileInfo) {
		if (this.needsSignIn()) return;
		new PromptModal(this.app, this, kind, editor.getSelection().trim(), async (prompt, model, size) => {
			const file = view.file;
			const label = kind === "image" ? "image" : "video";
			const progress = new Notice(`GenMagic is making the ${label}...`, 0);
			try {
				const made =
					kind === "image"
						? await makeImage(this.settings.token, { prompt, model, size })
						: await makeVideo(this.settings.token, { prompt, model, size }, (s) => progress.setMessage(`GenMagic is making the video... ${s} s (clips take one to a few minutes)`));
				const saved = await this.save(made, prompt, file);
				this.embed(editor, saved);
				progress.hide();
				new Notice(this.doneText(`${kind === "image" ? "Image" : "Video"} added`, made));
			} catch (e) {
				progress.hide();
				await this.report(e);
			}
		}).open();
	}

	async readAloud(editor: Editor, view: MarkdownView | MarkdownFileInfo) {
		if (this.needsSignIn()) return;
		const selected = editor.getSelection();
		let text = speakable(selected || editor.getValue());
		if (!text) {
			new Notice("There is nothing to read in this note.");
			return;
		}
		const shortened = text.length > SPEECH_MAX_CHARS;
		if (shortened) text = text.slice(0, SPEECH_MAX_CHARS).replace(/\s+\S*$/, "");
		const progress = new Notice("GenMagic is reading it aloud...", 0);
		try {
			const made = await makeSpeech(this.settings.token, { text, model: this.settings.speechModel, voice: this.settings.voice });
			const saved = await this.save(made, (selected || view.file?.basename || "note").slice(0, 60), view.file);
			this.embed(editor, saved);
			progress.hide();
			new Notice(this.doneText(shortened ? `Audio added (the first ${SPEECH_MAX_CHARS.toLocaleString()} characters; select a part to read the rest)` : "Audio added", made), shortened ? 10000 : 5000);
		} catch (e) {
			progress.hide();
			await this.report(e);
		}
	}

	private doneText(what: string, made: Made): string {
		const parts = [made.costCents > 0 ? `cost ${usd(made.costCents / 100)}` : "", made.balanceCents >= 0 ? `balance $${(made.balanceCents / 100).toFixed(2)}` : ""].filter(Boolean);
		return `${what}${parts.length ? ` (${parts.join(", ")})` : ""}.`;
	}

	/** Saves the file where Obsidian's attachment setting says, next to the note being edited. */
	private async save(made: Made, name: string, note: TFile | null): Promise<TFile> {
		const filename = `genmagic-${slug(name)}-${stamp()}.${made.extension}`;
		const path = normalizePath(await this.app.fileManager.getAvailablePathForAttachment(filename, note?.path));
		return this.app.vault.createBinary(path, made.bytes);
	}

	private embed(editor: Editor, file: TFile) {
		const link = this.app.fileManager.generateMarkdownLink(file, this.app.workspace.getActiveFile()?.path ?? "");
		const embed = link.startsWith("!") ? link : `!${link}`;
		const cursor = editor.getCursor("to");
		const line = editor.getLine(cursor.line);
		const atEnd = cursor.ch >= line.length;
		editor.setCursor(cursor);
		editor.replaceRange(`${atEnd && line.length ? "\n" : ""}${embed}\n`, atEnd ? { line: cursor.line, ch: line.length } : cursor);
	}
}

class PromptModal extends Modal {
	private prompt: string;
	private model: string;
	private size: string;

	constructor(
		app: App,
		private plugin: GenMagicPlugin,
		private kind: "image" | "video",
		initial: string,
		private onSubmit: (prompt: string, model: string, size: string) => void,
	) {
		super(app);
		this.prompt = initial;
		this.model = kind === "image" ? plugin.settings.imageModel : plugin.settings.videoModel;
		this.size = kind === "image" ? plugin.settings.imageSize : plugin.settings.videoSize;
	}

	onOpen() {
		const { contentEl } = this;
		this.setTitle(this.kind === "image" ? "Generate image" : "Generate short video");

		new Setting(contentEl).setName("Prompt").setDesc(this.kind === "image" ? "Describe the image." : "Describe the clip: subject, action, camera, light.");
		const area = contentEl.createEl("textarea", { cls: "genmagic-prompt", attr: { rows: "5", placeholder: this.kind === "image" ? "A watercolor map of a small coastal town, soft morning light" : "A slow dolly shot through a misty pine forest at sunrise" } });
		area.value = this.prompt;
		area.addEventListener("input", () => (this.prompt = area.value));

		const modelSetting = new Setting(contentEl).setName("Model").setDesc("Each model shows its price per result.");
		modelSetting.addDropdown((d) => {
			d.addOption("", "GenMagic's pick");
			d.setValue(this.model);
			d.onChange((v) => (this.model = v));
			void (async () => {
				try {
					for (const m of await this.plugin.modelsFor(this.kind)) d.addOption(m.id, `${m.name}${m.price !== undefined ? ` (${usd(m.price)})` : ""}`);
					d.setValue(this.model);
				} catch {
					modelSetting.setDesc("Could not load the model list; GenMagic's pick still works.");
				}
			})();
		});

		new Setting(contentEl).setName("Shape").addDropdown((d) => {
			const sizes = this.kind === "image" ? IMAGE_SIZES : VIDEO_SIZES;
			for (const [value, label] of Object.entries(sizes)) d.addOption(value, label);
			d.setValue(this.size in sizes ? this.size : Object.keys(sizes)[0]);
			this.size = d.getValue();
			d.onChange((v) => (this.size = v));
		});

		new Setting(contentEl).addButton((b) =>
			b
				.setButtonText(this.kind === "image" ? "Generate image" : "Generate video")
				.setCta()
				.onClick(() => {
					const text = this.prompt.trim();
					if (!text) {
						new Notice("Write a prompt first.");
						return;
					}
					this.close();
					this.onSubmit(text, this.model, this.size);
				}),
		);
		window.setTimeout(() => area.focus(), 0);
	}

	onClose() {
		this.contentEl.empty();
	}
}

class GenMagicSettingTab extends PluginSettingTab {
	private pending: PendingSignIn | null = null;
	private waiting = false;
	private cancelled = false;

	constructor(
		app: App,
		private plugin: GenMagicPlugin,
	) {
		super(app, plugin);
	}

	display(): void {
		const { containerEl } = this;
		containerEl.empty();
		const s = this.plugin.settings;

		if (s.token) {
			const account = new Setting(containerEl).setName("Signed in to GenMagic").setDesc("Checking your balance...");
			void this.showBalance(account);
			account.addButton((b) => b.setButtonText("Add credit").onClick(() => window.open(page("/pricing", "settings"))));
			account.addButton((b) =>
				b.setButtonText("Sign out").onClick(async () => {
					s.token = "";
					await this.plugin.saveSettings();
					this.display();
				}),
			);
		} else if (this.waiting) {
			new Setting(containerEl)
				.setName("Finish signing in on GenMagic's page")
				.setDesc("It opened in your browser. This updates by itself once you allow Obsidian.")
				.addButton((b) => b.setButtonText("Open the page again").onClick(() => this.pending && window.open(this.pending.url)))
				.addButton((b) =>
					b.setButtonText("Cancel").onClick(() => {
						this.cancelled = true;
						this.waiting = false;
						this.display();
					}),
				);
		} else {
			new Setting(containerEl)
				.setName("Sign in with GenMagic")
				.setDesc("Opens GenMagic in your browser. New here? Create a free account on the way; new verified accounts get starter credit, then you pay per result.")
				.addButton((b) => b.setButtonText("Sign in").setCta().onClick(() => void this.signIn()));
			new Setting(containerEl)
				.setName("Or use an API key")
				.setDesc(createFragment((f) => {
					f.appendText("Paste a key from ");
					f.createEl("a", { text: "your GenMagic account", href: page("/get-api-key", "settings") });
					f.appendText(".");
				}))
				.addText((t) => {
					t.inputEl.type = "password";
					t.setPlaceholder("gm_live_...");
					t.onChange(async (v) => {
						const key = v.trim();
						if (!/^gm_[a-z]+_[A-Za-z0-9]{16,}$/.test(key)) return;
						try {
							await balance(key);
							s.token = key;
							await this.plugin.saveSettings();
							new Notice("Connected to GenMagic.");
							this.display();
						} catch (e) {
							await this.plugin.report(e);
						}
					});
				});
		}

		new Setting(containerEl).setName("Defaults").setHeading();
		this.modelSetting("Image model", "image", s.imageModel, async (v) => ((s.imageModel = v), await this.plugin.saveSettings()));
		this.modelSetting("Video model", "video", s.videoModel, async (v) => ((s.videoModel = v), await this.plugin.saveSettings()));
		this.modelSetting("Voice model", "speech", s.speechModel, async (v) => ((s.speechModel = v), await this.plugin.saveSettings()));
		new Setting(containerEl).setName("Voice").addDropdown((d) => {
			for (const v of VOICES) d.addOption(v, v[0].toUpperCase() + v.slice(1));
			d.setValue(s.voice);
			d.onChange(async (v) => ((s.voice = v), await this.plugin.saveSettings()));
		});
		new Setting(containerEl).setDesc(
			createFragment((f) => {
				f.createEl("a", { text: "Compare every model and its price", href: page("/models", "settings") });
				f.appendText(". Files are saved where Obsidian puts attachments (Settings, Files and links).");
			}),
		);
	}

	private async showBalance(account: Setting) {
		const s = this.plugin.settings;
		try {
			const usdLeft = await balance(s.token);
			account.setDesc(usdLeft === null ? "Signed in." : `Balance: $${usdLeft.toFixed(2)}.`);
		} catch (e) {
			if (e instanceof GenMagicError && e.signedOut) {
				s.token = "";
				await this.plugin.saveSettings();
				this.display();
			} else account.setDesc("Signed in (the balance could not be read right now).");
		}
	}

	private modelSetting(name: string, kind: Kind, value: string, save: (v: string) => Promise<void>) {
		const setting = new Setting(this.containerEl).setName(name);
		setting.addDropdown((d) => {
			d.addOption("", "GenMagic's pick");
			d.setValue(value);
			d.onChange((v) => void save(v));
			void (async () => {
				try {
					for (const m of await this.plugin.modelsFor(kind)) d.addOption(m.id, `${m.name}${m.price !== undefined ? ` (${usd(m.price)}${m.unit === "minute" ? " a minute" : ""})` : ""}`);
					d.setValue(value);
				} catch {
					setting.setDesc("Could not load the model list right now.");
				}
			})();
		});
	}

	private async signIn() {
		try {
			this.pending = await prepareSignIn();
		} catch (e) {
			new Notice(`Could not reach GenMagic: ${e instanceof Error ? e.message : String(e)}`);
			return;
		}
		window.open(this.pending.url);
		this.waiting = true;
		this.cancelled = false;
		this.display();
		try {
			const token = await finishSignIn(this.pending, () => this.cancelled);
			this.plugin.settings.token = token;
			await this.plugin.saveSettings();
			new Notice("Signed in to GenMagic.");
		} catch (e) {
			if (!this.cancelled) new Notice(`Signing in did not finish: ${e instanceof Error ? e.message : String(e)}`);
		} finally {
			this.waiting = false;
			this.display();
		}
	}
}
