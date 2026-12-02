import { Component } from '@wordpress/element';
import { speak } from '@wordpress/a11y';
import { __, sprintf } from '@wordpress/i18n';
import { Notice } from '@wordpress/ui';
import type { ReactNode } from 'react';

interface Props {
	title: string;
	children: ReactNode;
}

interface State {
	/** Separate from `error`: a panel can throw a falsy value. */
	hasError: boolean;
	error: unknown;
}

function getMessage( title: string, error: unknown ) {
	// A boundary catches whatever was thrown, which is not always an `Error`.
	const message =
		typeof error === 'string'
			? error
			: ( error as { message?: unknown } | null )?.message;
	return {
		title: sprintf(
			/* translators: %s: the panel's title. */
			__( 'The "%s" panel could not be shown' ),
			title
		),
		cause: typeof message === 'string' ? message.trim() : '',
		description: __(
			'An unknown error occurred. Reload your browser to try again, or copy the error to report the problem or search.'
		),
	};
}

/**
 * Keeps a panel's failure inside its tab, so the rest of the editor stays
 * usable.
 */
export default class MediaEditorPanelErrorBoundary extends Component<
	Props,
	State
> {
	state: State = { hasError: false, error: null };

	static getDerivedStateFromError( error: unknown ): State {
		return { hasError: true, error };
	}

	componentDidCatch( error: unknown ) {
		const { title, cause, description } = getMessage(
			this.props.title,
			error
		);
		speak(
			[ `${ title }.`, cause, description ].filter( Boolean ).join( ' ' ),
			'assertive'
		);
	}

	render() {
		if ( ! this.state.hasError ) {
			return this.props.children;
		}
		const { title, cause, description } = getMessage(
			this.props.title,
			this.state.error
		);
		return (
			<Notice.Root intent="error">
				<Notice.Title>{ title }</Notice.Title>
				{ cause && <Notice.Description>{ cause }</Notice.Description> }
				<Notice.Description>{ description }</Notice.Description>
			</Notice.Root>
		);
	}
}
