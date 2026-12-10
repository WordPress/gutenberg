import { createContext } from '@wordpress/element';

/**
 * The element between the rail and the editor that the open section's panel
 * is drawn in. The shell owns the place; the editor fills it, since a section
 * such as Styles needs the editor around it.
 */
export const RailPanelContext = createContext< HTMLElement | null >( null );
