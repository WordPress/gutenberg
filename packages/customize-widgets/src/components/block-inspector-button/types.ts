import type { ComponentProps } from 'react';
import type { MenuItem } from '@wordpress/components';

export type BlockInspectorButtonProps = ComponentProps< typeof MenuItem > & {
	/**
	 * The inspector section of the sidebar that is being edited.
	 */
	inspector: {
		open: ( options: { returnFocusWhenClose: HTMLElement | null } ) => void;
	};
	/**
	 * Closes the menu that the button is in.
	 */
	closeMenu: () => void;
};
