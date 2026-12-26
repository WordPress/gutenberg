import { createContext } from '@wordpress/element';

export type GridMoveDirection = 'left' | 'right' | 'up' | 'down';

export type GridMover = ( direction: GridMoveDirection ) => boolean;

export const GridMoverContext = createContext< Map<
	string,
	GridMover
> | null >( null );
