import { Component } from '@wordpress/element';
import { speak } from '@wordpress/a11y';
import { useCopyToClipboard } from '@wordpress/compose';
import { __, _x, sprintf } from '@wordpress/i18n';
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

function getMessage( title: string ) {
	return {
		title: sprintf(
			/* translators: %s: the panel's title. */
			__( 'The "%s" panel could not be shown' ),
			title
		),
		description: __(
			'An unknown error occurred. Reload your browser to try again, or copy the error to report the problem or search.'
		),
	};
}

// A component, because the copy hook cannot run in the class below.
function CopyErrorButton( { error }: { error: unknown } ) {
	const ref = useCopyToClipboard< HTMLButtonElement >( () => {
		// A boundary catches whatever was thrown, which is not always an `Error`.
		const { message, stack } = ( error ?? {} ) as {
			message?: unknown;
			stack?: unknown;
		};
		const text = [ error, message ].find(
			( part ) => typeof part === 'string' && part
		);
		return [ text ?? 'An unknown error occurred.', stack ]
			.filter( ( part ) => typeof part === 'string' && part )
			.join( '\n\n' );
	} );
	return (
		<Notice.ActionButton variant="outline" ref={ ref }>
			{ _x( 'Copy error', 'button label' ) }
		</Notice.ActionButton>
	);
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

	componentDidCatch() {
		const { title, description } = getMessage( this.props.title );
		speak( `${ title }. ${ description }`, 'assertive' );
	}

	render() {
		if ( ! this.state.hasError ) {
			return this.props.children;
		}
		const { title, description } = getMessage( this.props.title );
		return (
			<Notice.Root intent="error">
				<Notice.Title>{ title }</Notice.Title>
				<Notice.Description>{ description }</Notice.Description>
				<Notice.Actions>
					<CopyErrorButton error={ this.state.error } />
				</Notice.Actions>
			</Notice.Root>
		);
	}
}
