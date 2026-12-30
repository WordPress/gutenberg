import type { ForwardedRef } from 'react';
import type { Block } from '@wordpress/blocks';
import clsx from 'clsx';
import { Button as WCButton } from '@wordpress/components';
import { forwardRef } from '@wordpress/element';
import { _x, sprintf } from '@wordpress/i18n';
import { Icon, plus } from '@wordpress/icons';
import deprecated from '@wordpress/deprecated';
import Inserter from '../inserter';
import type { ButtonBlockAppenderProps } from './types';
import type { InserterToggleRenderProps } from '../inserter/types';

interface PrivateButtonBlockAppenderProps extends ButtonBlockAppenderProps {
	/** Replaces the computed accessible label. */
	label?: string;
}

function ButtonBlockAppender(
	{
		rootClientId,
		className,
		onFocus,
		tabIndex,
		onSelect,
		label: labelOverride,
	}: PrivateButtonBlockAppenderProps,
	ref: ForwardedRef< HTMLButtonElement >
) {
	return (
		<Inserter
			position="bottom center"
			rootClientId={ rootClientId }
			__experimentalIsQuick
			onSelectOrClose={ ( ...args: [ Block? ] ) => {
				if ( onSelect && typeof onSelect === 'function' ) {
					onSelect( ...args );
				}
			} }
			renderToggle={ ( {
				onToggle,
				disabled,
				isOpen,
				blockTitle,
				hasSingleBlockType,
				appenderLabel,
			}: InserterToggleRenderProps ) => {
				const isToggleButton = ! hasSingleBlockType;

				let label;
				if ( labelOverride ) {
					label = labelOverride;
				} else if ( appenderLabel ) {
					// Block returns the full label; use directly (consistent with getBlockLabel).
					label = appenderLabel;
				} else if ( hasSingleBlockType ) {
					label = sprintf(
						// translators: %s: the name of the block when there is only one
						_x( 'Add %s', 'directly add the only allowed block' ),
						blockTitle.toLowerCase()
					);
				} else {
					label = _x(
						'Add block',
						'Generic label for block inserter button'
					);
				}

				return (
					// Disable reason: There shouldn't be a case where this button is disabled but not visually hidden.
					// eslint-disable-next-line @wordpress/components-no-unsafe-button-disabled
					<WCButton
						__next40pxDefaultSize
						ref={ ref }
						onFocus={ onFocus }
						tabIndex={ tabIndex }
						className={ clsx(
							className,
							'block-editor-button-block-appender'
						) }
						onClick={ onToggle }
						aria-haspopup={ isToggleButton ? 'true' : undefined }
						aria-expanded={ isToggleButton ? isOpen : undefined }
						disabled={ disabled }
						label={ label }
						showTooltip
					>
						<Icon icon={ plus } />
					</WCButton>
				);
			} }
			isAppender
		/>
	);
}

/**
 * Accepts a `label` prop that replaces the computed accessible label. Only
 * for use inside this package; the public component ignores `label`.
 */
export const PrivateButtonBlockAppender = forwardRef( ButtonBlockAppender );

function PublicButtonBlockAppender(
	props: ButtonBlockAppenderProps,
	ref: ForwardedRef< HTMLButtonElement >
) {
	// Keep the label override private.
	const { label, ...publicProps } = props as PrivateButtonBlockAppenderProps;
	return ButtonBlockAppender( publicProps, ref );
}

/**
 * Use `ButtonBlockAppender` instead.
 *
 * @deprecated
 */
export const ButtonBlockerAppender = forwardRef<
	HTMLButtonElement,
	ButtonBlockAppenderProps
>( ( props, ref ) => {
	deprecated( `wp.blockEditor.ButtonBlockerAppender`, {
		alternative: 'wp.blockEditor.ButtonBlockAppender',
		since: '5.9',
	} );

	return PublicButtonBlockAppender( props, ref );
} );

/**
 * @see https://github.com/WordPress/gutenberg/blob/HEAD/packages/block-editor/src/components/button-block-appender/README.md
 */
export default forwardRef( PublicButtonBlockAppender );
