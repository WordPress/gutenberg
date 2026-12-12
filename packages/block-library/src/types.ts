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
		__experimentalTemplateInheritance?: boolean;
		__unstableAutoRegisterBlocks?: string[];
	}
}
