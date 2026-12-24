import { Component } from '@wordpress/element';
import { speak } from '@wordpress/a11y';
import { __, _x } from '@wordpress/i18n';
import { Card, CollapsibleCard, Notice, Stack, Text } from '@wordpress/ui';
import { useCopyToClipboard } from '@wordpress/compose';
import { doAction } from '@wordpress/hooks';
import type { ErrorInfo } from 'react';
import type {
	CaughtError,
	CopyButtonProps,
	ErrorBoundaryProps,
	ErrorBoundaryState,
	ErrorReportProps,
	ErrorSection,
} from './types';

function getErrorNotice() {
	return {
		title: __( 'The editor has crashed' ),
		description: __(
			'An unknown error occurred. Reload your browser to try again, or copy the error to report the problem or search.'
		),
	};
}

// A boundary catches whatever was thrown, which is not always an `Error`.
function getErrorName( error: CaughtError ) {
	return ( error instanceof Error && error.name ) || 'Error';
}

function getErrorMessage( error: CaughtError ) {
	if ( typeof error === 'string' && error ) {
		return error;
	}

	if ( typeof error?.message === 'string' && error.message ) {
		return error.message;
	}

	return 'An unknown error occurred.';
}

// The sections of the report, shared by the copied Markdown and the details
// panel so that the two cannot drift apart. Deliberately untranslated: both
// are developer-facing, and the report is pasted into a bug report.
function getErrorSections(
	error: CaughtError,
	componentStack: ErrorReportProps[ 'componentStack' ]
) {
	const sections: ErrorSection[] = [
		{ label: getErrorName( error ), content: getErrorMessage( error ) },
	];

	if ( error?.stack ) {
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
	error: CaughtError,
	componentStack: ErrorReportProps[ 'componentStack' ]
) {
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
}: CopyButtonProps ) {
	const ref = useCopyToClipboard( text );
	return (
		<Notice.ActionButton variant={ variant } ref={ ref }>
			{ children }
		</Notice.ActionButton>
	);
}

function ErrorReport( { error, componentStack }: ErrorReportProps ) {
	return (
		<Stack
			className="customize-widgets-error-boundary__report"
			direction="column"
			gap="md"
		>
			{ getErrorSections( error, componentStack ).map(
				( { label, content } ) => (
					<Stack key={ label } direction="column" gap="xs">
						<Text
							variant="heading-md"
							className="customize-widgets-error-boundary__report-title"
						>
							{ label }
						</Text>
						<pre className="customize-widgets-error-boundary__report-section">
							{ content }
						</pre>
					</Stack>
				)
			) }
		</Stack>
	);
}

function ErrorDetails( { error, componentStack }: ErrorReportProps ) {
	return (
		<CollapsibleCard.Root className="customize-widgets-error-boundary__details">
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

export default class ErrorBoundary extends Component<
	ErrorBoundaryProps,
	ErrorBoundaryState
> {
	constructor( ...args: [ ErrorBoundaryProps ] ) {
		super( ...args );

		this.state = {
			error: null,
			componentStack: null,
		};
	}

	componentDidCatch( error: Error, errorInfo: ErrorInfo ) {
		const { title, description } = getErrorNotice();
		speak( `${ title }. ${ description }`, 'assertive' );
		this.setState( { componentStack: errorInfo?.componentStack } );
		doAction( 'editor.ErrorBoundary.errorLogged', error, errorInfo );
	}

	static getDerivedStateFromError( error: CaughtError ) {
		return { error };
	}

	render() {
		const { error, componentStack } = this.state;
		if ( ! error ) {
			return this.props.children;
		}

		const { title, description } = getErrorNotice();

		return (
			<Stack
				className="customize-widgets-error-boundary"
				direction="column"
				gap="lg"
			>
				<Notice.Root intent="error">
					<Notice.Title>{ title }</Notice.Title>
					<Notice.Description>{ description }</Notice.Description>
					<Notice.Actions>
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
