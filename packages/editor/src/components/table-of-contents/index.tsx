import { __ } from '@wordpress/i18n';
import { Dropdown, Button } from '@wordpress/components';
import { useSelect } from '@wordpress/data';
import { info } from '@wordpress/icons';
import { forwardRef } from '@wordpress/element';
import type { ComponentPropsWithoutRef, ForwardedRef } from 'react';
import { store as blockEditorStore } from '@wordpress/block-editor';
import TableOfContentsPanel from './panel';

type ButtonOnlyProps = Extract<
	ComponentPropsWithoutRef< typeof Button >,
	{ href?: undefined }
>;

type TableOfContentsProps = {
	hasOutlineItemsDisabled?: boolean;
	repositionDropdown?: boolean;
} & Omit<
	ButtonOnlyProps,
	| 'onClick'
	| 'icon'
	| 'label'
	| 'tooltipPosition'
	| 'aria-expanded'
	| 'aria-haspopup'
	| 'aria-disabled'
>;

function TableOfContents(
	{
		hasOutlineItemsDisabled,
		repositionDropdown,
		...props
	}: TableOfContentsProps,
	ref: ForwardedRef< HTMLButtonElement >
) {
	const hasBlocks = useSelect(
		( select ) => !! select( blockEditorStore ).getBlockCount(),
		[]
	);
	return (
		<Dropdown
			popoverProps={ {
				placement: repositionDropdown ? 'right' : 'bottom',
			} }
			className="table-of-contents"
			contentClassName="table-of-contents__popover"
			renderToggle={ ( { isOpen, onToggle } ) => (
				<Button
					__next40pxDefaultSize
					{ ...props }
					ref={ ref }
					onClick={ hasBlocks ? onToggle : undefined }
					icon={ info }
					aria-expanded={ isOpen }
					aria-haspopup="true"
					/* translators: button label text should, if possible, be under 16 characters. */
					label={ __( 'Details' ) }
					tooltipPosition="bottom"
					aria-disabled={ ! hasBlocks }
				/>
			) }
			renderContent={ ( { onClose } ) => (
				<TableOfContentsPanel
					onRequestClose={ onClose }
					hasOutlineItemsDisabled={ hasOutlineItemsDisabled }
				/>
			) }
		/>
	);
}

/**
 * Renders a table of contents component.
 */
export default forwardRef( TableOfContents );
