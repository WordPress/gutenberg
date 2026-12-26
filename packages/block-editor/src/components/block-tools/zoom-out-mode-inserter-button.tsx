import clsx from 'clsx';
import { Button as WCButton } from '@wordpress/components';
import { plus } from '@wordpress/icons';
import { _x } from '@wordpress/i18n';
import { forwardRef } from '@wordpress/element';
import type { ForwardedRef } from 'react';
import type { ZoomOutModeInserterButtonProps } from './types';

function ZoomOutModeInserterButton(
	{
		onClick,
		isExpanded,
		isHidden,
		label = _x(
			'Add pattern',
			'Generic label for pattern inserter button'
		),
	}: ZoomOutModeInserterButtonProps,
	ref: ForwardedRef< HTMLButtonElement >
) {
	return (
		<WCButton
			ref={ ref }
			style={ isHidden ? { visibility: 'hidden' } : undefined }
			variant="primary"
			icon={ plus }
			size="compact"
			className={ clsx(
				'block-editor-button-pattern-inserter__button',
				'block-editor-block-tools__zoom-out-mode-inserter-button'
			) }
			onClick={ onClick }
			aria-expanded={ isExpanded }
			label={ label }
		/>
	);
}

export default forwardRef( ZoomOutModeInserterButton );
