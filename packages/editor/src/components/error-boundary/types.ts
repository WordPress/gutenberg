import type { ReactNode } from 'react';

export interface ErrorSection {
	label: string;
	content: string;
	preformatted?: boolean;
}

export interface ErrorBoundaryProps {
	canCopyContent?: boolean;
	children?: ReactNode;
}

export interface ErrorBoundaryState {
	error: unknown;
	componentStack: string | null | undefined;
	content: string | undefined;
}
