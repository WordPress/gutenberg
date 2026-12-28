import {
	createContext,
	useCallback,
	useContext,
	useMemo,
	useState,
} from '@wordpress/element';

type StyleBookNotesContextValue = {
	pendingAnchor: string | null;
	setPendingAnchor: ( anchor: string | null ) => void;
	activeAnchor: string | null;
	/**
	 * Changes each time an anchor is made active, even the one that already is.
	 */
	activeAnchorRequest: number;
	setActiveAnchor: ( anchor: string | null ) => void;
};

/**
 * Shared state between the Style Book canvas and the Style Book notes sidebar.
 *
 * The two live in different parts of the tree - the canvas inside the editor
 * interface, the sidebar in a complementary-area fill - so they cannot pass
 * props to each other, and a context provider high enough to cover both is the
 * lightest way to connect them without adding editor store surface for what is
 * transient UI state.
 *
 * Control flows one way in each direction. The canvas sets `pendingAnchor`
 * when someone asks to add a note on an example, and the sidebar opens a form
 * for it. The sidebar sets `activeAnchor` when a thread is selected, and the
 * canvas scrolls that example into view and highlights it.
 */
const StyleBookNotesContext = createContext< StyleBookNotesContextValue >( {
	pendingAnchor: null,
	setPendingAnchor: () => {},
	activeAnchor: null,
	activeAnchorRequest: 0,
	setActiveAnchor: () => {},
} );

export function StyleBookNotesProvider( {
	children,
}: {
	children?: React.ReactNode;
} ) {
	const [ pendingAnchor, setPendingAnchor ] = useState< string | null >(
		null
	);
	const [ active, setActive ] = useState< {
		anchor: string | null;
		request: number;
	} >( { anchor: null, request: 0 } );
	const setActiveAnchor = useCallback(
		( anchor: string | null ) =>
			setActive( ( { request } ) => ( {
				anchor,
				request: request + 1,
			} ) ),
		[]
	);

	const value = useMemo(
		() => ( {
			pendingAnchor,
			setPendingAnchor,
			activeAnchor: active.anchor,
			activeAnchorRequest: active.request,
			setActiveAnchor,
		} ),
		[ pendingAnchor, active, setActiveAnchor ]
	);

	return (
		<StyleBookNotesContext.Provider value={ value }>
			{ children }
		</StyleBookNotesContext.Provider>
	);
}

export function useStyleBookNotesContext() {
	return useContext( StyleBookNotesContext );
}
