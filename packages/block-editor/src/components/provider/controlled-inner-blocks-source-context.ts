import { createContext } from '@wordpress/element';

/**
 * What the inner block controller below renders, such as the entity it syncs
 * its inner blocks with. A block that controls its inner blocks provides it
 * around its inner blocks, so that the controllers rendering the same source
 * can tell that they are copies of each other.
 */
export const ControlledInnerBlocksSourceContext = createContext<
	string | undefined
>( undefined );
