import type { Decorator } from '@storybook/react-vite';
import { useId, useState } from '@wordpress/element';

export const WithCustomControls: Decorator = ( Story, context ) => {
	const textareaId = useId();
	const [ partialProps, setPartialProps ] = useState<
		Record< string, unknown >
	>( {} );

	if ( context.globals.customE2EControls === 'hide' ) {
		return <Story { ...context } />;
	}

	const contextWithControlledProps = {
		...context,
		// override args with the ones set by custom controls
		args: { ...context.args, ...partialProps },
	};

	return (
		<>
			<Story { ...contextWithControlledProps } />

			<p>Props:</p>
			<pre>
				{ JSON.stringify(
					contextWithControlledProps.args,
					undefined,
					4
				) }
			</pre>

			<hr />

			<form
				name="e2e-controls-form"
				onSubmit={ ( event ) => {
					event.preventDefault();

					const form = event.target as typeof event.target & {
						elements: { props: HTMLTextAreaElement };
					};
					const propsRawText = form.elements.props.value;

					const propsParsed: Record< string, unknown > =
						JSON.parse( propsRawText );

					setPartialProps( ( oldProps ) => ( {
						...oldProps,
						...propsParsed,
					} ) );
				} }
			>
				<p>
					<label htmlFor={ textareaId }>Raw props</label>
					<textarea name="props" id={ textareaId } />
				</p>
				<button type="submit">Set props</button>
			</form>
		</>
	);
};
