import type { ComponentProps } from 'react';
import type { MenuItem } from '@wordpress/components';
import type { InspectorSection } from '../../types';

export type BlockInspectorButtonProps = ComponentProps< typeof MenuItem > & {
	/**
	 * The inspector section of the sidebar that is being edited.
	 */
	inspector: Pick< InspectorSection, 'open' >;
	/**
	 * Closes the menu that the button is in.
	 */
	closeMenu: () => void;
};
