import { createContext, useMemo, useContext } from '@wordpress/element';
import type {
	SidebarControlsContextValue,
	SidebarControlsProps,
} from './types';

export const SidebarControlsContext = createContext<
	SidebarControlsContextValue | undefined
>( undefined );
SidebarControlsContext.displayName = 'SidebarControlsContext';

export default function SidebarControls( {
	sidebarControls,
	activeSidebarControl,
	children,
}: SidebarControlsProps ) {
	const context = useMemo(
		() => ( {
			sidebarControls,
			activeSidebarControl,
		} ),
		[ sidebarControls, activeSidebarControl ]
	);

	return (
		<SidebarControlsContext.Provider value={ context }>
			{ children }
		</SidebarControlsContext.Provider>
	);
}

export function useSidebarControls() {
	const { sidebarControls } = useContext( SidebarControlsContext )!;

	return sidebarControls;
}

export function useActiveSidebarControl() {
	const { activeSidebarControl } = useContext( SidebarControlsContext )!;

	return activeSidebarControl;
}
