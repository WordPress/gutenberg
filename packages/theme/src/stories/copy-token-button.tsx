import { speak } from '@wordpress/a11y';
import { useCopyToClipboard } from '@wordpress/compose';
import { useEffect, useState } from '@wordpress/element';
import { check, copy, error } from '@wordpress/icons';
import {
	// Storybook documentation only, which does not run in a WordPress environment.
	// eslint-disable-next-line @wordpress/use-recommended-components
	IconButton,
} from '@wordpress/ui';
import styles from './copy-token-button.module.css';

const FEEDBACK_TIMEOUT = 2000;

type CopyResult = 'idle' | 'copied' | 'error';

const RESULT_ICON = {
	idle: copy,
	copied: check,
	error,
};

/**
 * Icon button that copies a token as a `var()` reference. It is revealed when
 * its token row is hovered or focused (see the `data-token-row` attribute),
 * and stays visible while its icon shows the result.
 *
 * Follows the "Design System/Patterns/Copy to Clipboard" pattern.
 *
 * @param props
 * @param props.name        Token CSS custom property name.
 * @param props.describedBy Id of the element naming the token, so that the
 *                          otherwise identical "Copy" buttons are told apart.
 */
export function CopyTokenButton( {
	name,
	describedBy,
}: {
	name: string;
	describedBy: string;
} ) {
	// Each result is a new object, so a repeat of the same outcome restarts
	// the time the icon stays visible.
	const [ feedback, setFeedback ] = useState< { result: CopyResult } >( {
		result: 'idle',
	} );

	useEffect( () => {
		if ( feedback.result === 'idle' ) {
			return;
		}
		const timeoutId = setTimeout(
			() => setFeedback( { result: 'idle' } ),
			FEEDBACK_TIMEOUT
		);
		return () => clearTimeout( timeoutId );
	}, [ feedback ] );

	function report( result: Exclude< CopyResult, 'idle' >, message: string ) {
		setFeedback( { result } );
		speak( message );
	}

	const ref = useCopyToClipboard< HTMLButtonElement >(
		`var(${ name })`,
		() => report( 'copied', 'Copied to clipboard' ),
		() => report( 'error', "Couldn't copy to clipboard." )
	);

	return (
		<IconButton
			ref={ ref }
			className={ styles.button }
			data-copy-result={
				feedback.result === 'idle' ? undefined : feedback.result
			}
			variant="minimal"
			tone="neutral"
			size="compact"
			icon={ RESULT_ICON[ feedback.result ] }
			label="Copy"
			aria-describedby={ describedBy }
		/>
	);
}
