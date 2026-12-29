import { createContext } from '@wordpress/element';
import type { PlaylistContextValue } from './types';

export const PlaylistContext = createContext< PlaylistContextValue >( {
	currentTrackClientId: null,
	setCurrentTrackClientId: () => {},
} );
