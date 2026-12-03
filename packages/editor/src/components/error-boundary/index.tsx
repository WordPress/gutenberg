import { Component } from '@wordpress/element';
import type { ErrorInfo, ReactNode } from 'react';
import { speak } from '@wordpress/a11y';
import { __, _x } from '@wordpress/i18n';
import { Card, CollapsibleCard, Notice, Stack, Text } from '@wordpress/ui';
import { select } from '@wordpress/data';
import { useCopyToClipboard } from '@wordpress/compose';
import { doAction } from '@wordpress/hooks';
import { store as editorStore } from '../../store';

declare global {
	// eslint-disable-next-line @wordpress/wp-global-usage
	var SCRIPT_DEBUG: boolean | undefined;
}

function getContent(): string | undefined {
	try {
		// While `select` in a component is generally discouraged, it is
		// used here because it (a) reduces the chance of data loss in the
		// case of additional errors by performing a direct retrieval and
		// (b) avoids the performance cost associated with unnecessary
		// content serialization throughout the lifetime of a non-erroring
		// application.
		return select( editorStore ).getEditedPostContent();
	} catch {}
	return undefined;
}

function getErrorNotice() {
	return {
		title: __( 'The editor has crashed' ),
		description: __(
			'An unknown error occurred. Reload your browser to try again, or copy the error to report the problem or search.'
		),
	};
}

// A boundary catches whatever was thrown, which is not always an `Error`.
function getErrorName( error: unknown ): string {
	return ( error instanceof Error && error.name ) || 'Error';
}

function getErrorMessage( error: unknown ): string {
	if ( typeof error === 'string' && error ) {
		return error;
	}

	if (
		typeof error === 'object' &&
		error !== null &&
		'message' in error &&
		typeof error.message === 'string' &&
		error.message
	) {
		return error.message;
	}

	return 'An unknown error occurred.';
}

interface ErrorSection {
	label: string;
	content: string;
	preformatted?: boolean;
}

// The sections of the report, shared by the copied Markdown and the details
// panel so that the two cannot drift apart. Deliberately untranslated: both
// are developer-facing, and the report is pasted into a bug report.
function getErrorSections(
	error: unknown,
	componentStack?: string | null
): ErrorSection[] {
	const sections: ErrorSection[] = [
		{ label: getErrorName( error ), content: getErrorMessage( error ) },
	];

	if (
		typeof error === 'object' &&
		error !== null &&
		'stack' in error &&
		typeof error.stack === 'string' &&
		error.stack
	) {
		sections.push( {
			label: 'Stack',
			content: error.stack.trim(),
			preformatted: true,
		} );
	}

	if ( componentStack ) {
		sections.push( {
			label: 'Component stack',
			content: componentStack.trim(),
			preformatted: true,
		} );
	}

	sections.push( {
		label: 'Environment',
		content: `User agent: ${ window.navigator.userAgent }`,
		preformatted: true,
	} );

	return sections;
}

// Markdown, so the report stays readable as plain text and renders when pasted
// into a bug report.
function getErrorReport(
	error: unknown,
	componentStack?: string | null
): string {
	const sections = getErrorSections( error, componentStack ).map(
		( { label, content, preformatted } ) =>
			`**${ label }**\n\n${
				preformatted ? `\`\`\`\n${ content }\n\`\`\`` : content
			}`
	);

	return [ '### Error report', ...sections ].join( '\n\n' );
}

function CopyButton( {
	text,
	children,
	variant = 'outline',
}: {
	text: string | ( () => string );
	children: ReactNode;
	variant?: 'outline' | 'solid';
} ) {
	const ref = useCopyToClipboard( text );
	return (
		<Notice.ActionButton variant={ variant } ref={ ref }>
			{ children }
		</Notice.ActionButton>
	);
}

function ErrorReport( {
	error,
	componentStack,
}: {
	error: unknown;
	componentStack?: string | null;
} ) {
	return (
		<Stack
			className="editor-error-boundary__report"
			direction="column"
			gap="md"
		>
			{ getErrorSections( error, componentStack ).map(
				( { label, content } ) => (
					<Stack key={ label } direction="column" gap="xs">
						<Text variant="heading-md">{ label }</Text>
						<pre className="editor-error-boundary__report-section">
							{ content }
						</pre>
					</Stack>
				)
			) }
		</Stack>
	);
}

function ErrorDetails( {
	error,
	componentStack,
}: {
	error: unknown;
	componentStack?: string | null;
} ) {
	return (
		<CollapsibleCard.Root className="editor-error-boundary__details">
			<CollapsibleCard.Header>
				<Card.Title>{ __( 'Error details' ) }</Card.Title>
			</CollapsibleCard.Header>
			<CollapsibleCard.Content>
				<ErrorReport
					error={ error }
					componentStack={ componentStack }
				/>
			</CollapsibleCard.Content>
		</CollapsibleCard.Root>
	);
}

interface ErrorBoundaryProps {
	canCopyContent?: boolean;
	children?: ReactNode;
}

interface ErrorBoundaryState {
	error: unknown;
	componentStack: string | null | undefined;
	content: string | undefined;
}

class ErrorBoundary extends Component<
	ErrorBoundaryProps,
	ErrorBoundaryState
> {
	constructor( props: ErrorBoundaryProps ) {
		super( props );

		this.state = {
			error: null,
			componentStack: null,
			content: undefined,
		};
	}

	componentDidCatch( error: unknown, errorInfo: ErrorInfo ) {
		const { title, description } = getErrorNotice();
		speak( `${ title }. ${ description }`, 'assertive' );
		this.setState( { componentStack: errorInfo?.componentStack } );
		doAction( 'editor.ErrorBoundary.errorLogged', error, errorInfo );
	}

	static getDerivedStateFromError(
		error: unknown
	): Partial< ErrorBoundaryState > {
		// Read the content now, while rendering. Once the crashed tree
		// unmounts, the editor provider clears the current post, so
		// `componentDidCatch` would be too late.
		return { error, content: getContent() };
	}

	render() {
		const { error, componentStack, content } = this.state;
		const { canCopyContent = false } = this.props;
		if ( ! error ) {
			return this.props.children;
		}

		const { title, description } = getErrorNotice();

		return (
			<Stack
				className="editor-error-boundary"
				direction="column"
				gap="lg"
			>
				<Notice.Root intent="error">
					<Notice.Title>{ title }</Notice.Title>
					<Notice.Description>{ description }</Notice.Description>
					<Notice.Actions>
						{ canCopyContent && content !== undefined && (
							<CopyButton text={ content }>
								{ __( 'Copy contents' ) }
							</CopyButton>
						) }
						<CopyButton
							variant="solid"
							text={ () =>
								getErrorReport( error, componentStack )
							}
						>
							{ _x( 'Copy error', 'button label' ) }
						</CopyButton>
					</Notice.Actions>
				</Notice.Root>
				{ globalThis.SCRIPT_DEBUG ? (
					<ErrorDetails
						error={ error }
						componentStack={ componentStack }
					/>
				) : null }
			</Stack>
		);
	}
}

/**
 * ErrorBoundary is used to catch JavaScript errors anywhere in a child component tree, log those errors, and display a fallback UI.
 *
 * It uses the lifecycle methods getDerivedStateFromError and componentDidCatch to catch errors in a child component tree.
 *
 * getDerivedStateFromError is used to render a fallback UI after an error has been thrown, and componentDidCatch is used to log error information.
 *
 * @class ErrorBoundary
 * @augments Component
 */
export default ErrorBoundary;
