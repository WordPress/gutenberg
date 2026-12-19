export interface CoreBlockModule {
	name: string;
	metadata: {
		__experimental?: boolean | string;
		[ key: string ]: unknown;
	};
	init: () => unknown;
}

declare global {
	interface Window {
		__experimentalEnableBlockExperiments?: boolean;
		__experimentalBacklinks?: boolean;
		__unstableAutoRegisterBlocks?: string[];
	}
}
