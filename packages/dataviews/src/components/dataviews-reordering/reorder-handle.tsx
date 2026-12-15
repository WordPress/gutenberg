import clsx from 'clsx';
import type { ButtonHTMLAttributes } from 'react';
import { Icon, dragHandle } from '@wordpress/icons';
import type { HandleProps } from './use-reordering';

type ReorderHandleProps = {
	handleProps: HandleProps;
	label: string;
	onKeyDown?: React.KeyboardEventHandler< HTMLButtonElement >;
} & Omit< ButtonHTMLAttributes< HTMLButtonElement >, 'onKeyDown' | 'type' >;

/**
 * The drag handle of a reorderable row. Only rendered when reordering is
 * available: grabbing the handle starts a drag, Enter or space picks the
 * item up for arrow-key reordering.
 *
 * Extra props (such as the ones a Composite.Item registers) are forwarded to
 * the button, composing keyboard handlers.
 */
export default function ReorderHandle( {
	handleProps,
	label,
	onKeyDown,
	className,
	...props
}: ReorderHandleProps ) {
	const { onKeyDown: handleKeyDown, ...restHandleProps } = handleProps;
	return (
		<button
			type="button"
			aria-label={ label }
			{ ...props }
			{ ...restHandleProps }
			className={ clsx( restHandleProps.className, className ) }
			onKeyDown={ ( event ) => {
				handleKeyDown( event );
				if ( ! event.defaultPrevented ) {
					onKeyDown?.( event );
				}
			} }
		>
			<Icon icon={ dragHandle } size={ 24 } />
		</button>
	);
}
