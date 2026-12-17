import type { ReactNode } from 'react';

export type StyleProviderProps = {
	/**
	 * The children elements.
	 */
	children: ReactNode;
	/**
	 * Document or shadow root the children render in.
	 */
	document: Document | ShadowRoot;
};
