import clsx from 'clsx';
import { __ } from '@wordpress/i18n';
import { Button as WCButton } from '@wordpress/components';
import { keyboardReturn } from '@wordpress/icons';
import URLInput from '../url-input';
import type { URLPopoverLinkEditorProps } from './types';

export default function LinkEditor( {
	autocompleteRef,
	className,
	onChangeInputValue,
	value,
	...props
}: URLPopoverLinkEditorProps ) {
	return (
		<form
			className={ clsx(
				'block-editor-url-popover__link-editor',
				className
			) }
			{ ...props }
		>
			<URLInput
				value={ value }
				onChange={ onChangeInputValue }
				autocompleteRef={ autocompleteRef }
			/>
			<WCButton
				icon={ keyboardReturn }
				label={ __( 'Apply' ) }
				type="submit"
				size="compact"
			/>
		</form>
	);
}
