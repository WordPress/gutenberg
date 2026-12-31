import { Autocomplete as _Autocomplete } from '@base-ui/react/autocomplete';
import { forwardRef } from '@wordpress/element';
import { closeSmall } from '@wordpress/icons';
import { _x } from '@wordpress/i18n';
import { IconButton } from '../../../icon-button';
import type { AutocompleteClearProps } from './types';

const DEFAULT_RENDER = (
	{
		'aria-label': ariaLabel = _x( 'Clear', 'verb' ),
		...props
	}: AutocompleteClearProps,
	{ disabled }: _Autocomplete.Clear.State
) => (
	<IconButton
		icon={ closeSmall }
		focusableWhenDisabled={ false }
		disabled={ disabled }
		aria-hidden={ disabled || undefined }
		size="small"
		variant="minimal"
		tone="neutral"
		label={ ariaLabel }
		{ ...props }
	/>
);

/**
 * A button that clears the input value.
 *
 * Avoid it in most cases. It is not a Tab stop, and deleting the text does the
 * same thing. See the [Usage Guidelines](https://wordpress.github.io/gutenberg/?path=/docs/design-system-components-form-primitives-autocomplete--usage-guidelines)
 * for the reasons and exceptions.
 */
export const Clear = forwardRef< HTMLButtonElement, AutocompleteClearProps >(
	function UnforwardedClear(
		{ render = DEFAULT_RENDER, ...restProps },
		ref
	) {
		return (
			<_Autocomplete.Clear
				ref={ ref }
				render={ render }
				{ ...restProps }
			/>
		);
	}
);
