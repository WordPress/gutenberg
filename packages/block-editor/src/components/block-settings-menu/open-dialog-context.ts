import { createContext } from '@wordpress/element';

export type BlockDialogName = 'lock' | 'rename';

/**
 * Lets an item of the block settings menu open a dialog. The menu closes and
 * removes its items when one is clicked, so the dialog is rendered outside it.
 */
export const OpenDialogContext = createContext<
	( name: BlockDialogName, clientId: string ) => void
>( () => {} );
