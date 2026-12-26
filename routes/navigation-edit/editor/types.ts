declare global {
	interface WPGlobal {
		blockLibrary: { privateApis: unknown };
	}
	interface Window {
		wp: WPGlobal;
	}
}

export {};
