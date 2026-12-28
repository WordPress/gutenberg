import type { ComponentProps, ReactNode } from 'react';
import type { Notice } from '@wordpress/ui';

/**
 * What the boundary caught, which is not always an `Error`. Only the fields
 * that the error report reads are declared.
 */
export interface CaughtError {
	message?: unknown;
	stack?: string;
}

export interface ErrorSection {
	label: string;
	content: string;
	preformatted?: boolean;
}

export interface CopyButtonProps {
	text: string | ( () => string );
	children: ReactNode;
	variant?: ComponentProps< typeof Notice.ActionButton >[ 'variant' ];
}

export interface ErrorReportProps {
	error: CaughtError;
	componentStack: string | null | undefined;
}

export interface ErrorBoundaryProps {
	children?: ReactNode;
}

export interface ErrorBoundaryState {
	error: CaughtError | null;
	componentStack: string | null | undefined;
}
