import {
	createContext,
	useCallback,
	useContext,
	useEffect,
	useMemo,
	useRef,
} from '@wordpress/element';
import type { ReactNode } from 'react';
import { useScheduleValidation } from '../utils/use-schedule-validation';

const VALIDATION_ENABLED = process.env.NODE_ENV !== 'production';

function warn( message: string ) {
	// NavigationMenu authoring validation is intentionally non-fatal.
	// eslint-disable-next-line no-console
	console.warn( `NavigationMenu: ${ message }` );
}

const noopRegistration = () => () => {};

type NavigationMenuContextValue = {
	depth: number;
	orientation: 'horizontal' | 'vertical';
	registerActiveLink: ( id: object, active: boolean ) => () => void;
	registerItemValue: ( value: unknown ) => () => void;
};

type NavigationMenuContextProviderProps = {
	children: ReactNode;
	isNamed: boolean;
	orientation: 'horizontal' | 'vertical';
};

const NavigationMenuContext =
	createContext< NavigationMenuContextValue | null >( null );

// Registers a part rendered in Content without a Root of its own in between.
const FlyoutPlacementContext = createContext< ( () => () => void ) | null >(
	null
);

export function useNavigationMenuContext() {
	const context = useContext( NavigationMenuContext );

	if ( ! context ) {
		throw new Error(
			'NavigationMenu: Component must be rendered within NavigationMenu.Root.'
		);
	}

	return context;
}

function useDepth() {
	const parentContext = useContext( NavigationMenuContext );
	return parentContext ? parentContext.depth + 1 : 0;
}

function NavigationMenuContextProviderDev( {
	children,
	isNamed,
	orientation,
}: NavigationMenuContextProviderProps ) {
	const depth = useDepth();
	const activeLinksRef = useRef( new Set< object >() );
	const itemValuesRef = useRef( new Map< unknown, number >() );
	const scheduleValidation = useScheduleValidation( () => {
		if ( depth === 0 && ! isNamed ) {
			warn(
				'Outer Root requires an accessible name through aria-label or aria-labelledby.'
			);
		}

		if ( activeLinksRef.current.size > 1 ) {
			warn( 'Only one Link in the same Root should be active.' );
		}

		if (
			Array.from( itemValuesRef.current.values() ).some(
				( count ) => count > 1
			)
		) {
			warn( 'Item values must be unique within the same Root.' );
		}
	} );

	const registerActiveLink = useCallback(
		( id: object, active: boolean ) => {
			if ( ! active ) {
				return () => {};
			}

			activeLinksRef.current.add( id );
			scheduleValidation();

			return () => {
				activeLinksRef.current.delete( id );
				scheduleValidation();
			};
		},
		[ scheduleValidation ]
	);

	const registerItemValue = useCallback(
		( value: unknown ) => {
			if ( value === undefined ) {
				return () => {};
			}

			itemValuesRef.current.set(
				value,
				( itemValuesRef.current.get( value ) ?? 0 ) + 1
			);
			scheduleValidation();

			return () => {
				const nextCount =
					( itemValuesRef.current.get( value ) ?? 1 ) - 1;
				if ( nextCount === 0 ) {
					itemValuesRef.current.delete( value );
				} else {
					itemValuesRef.current.set( value, nextCount );
				}
				scheduleValidation();
			};
		},
		[ scheduleValidation ]
	);

	useEffect( () => {
		scheduleValidation();
	}, [ isNamed, scheduleValidation ] );

	const contextValue = useMemo(
		() => ( {
			depth,
			orientation,
			registerActiveLink,
			registerItemValue,
		} ),
		[ depth, orientation, registerActiveLink, registerItemValue ]
	);

	return (
		<NavigationMenuContext.Provider value={ contextValue }>
			<FlyoutPlacementContext.Provider value={ null }>
				{ children }
			</FlyoutPlacementContext.Provider>
		</NavigationMenuContext.Provider>
	);
}

/**
 * Production provider that only shares the depth and orientation.
 */
function NavigationMenuContextProviderProd( {
	children,
	orientation,
}: NavigationMenuContextProviderProps ) {
	const depth = useDepth();
	const contextValue = useMemo(
		() => ( {
			depth,
			orientation,
			registerActiveLink: noopRegistration,
			registerItemValue: noopRegistration,
		} ),
		[ depth, orientation ]
	);

	return (
		<NavigationMenuContext.Provider value={ contextValue }>
			{ children }
		</NavigationMenuContext.Provider>
	);
}

/**
 * Shares the depth and orientation of a Root with its parts. In development,
 * it also validates the Root's name, active links, and item values.
 */
export const NavigationMenuContextProvider = VALIDATION_ENABLED
	? NavigationMenuContextProviderDev
	: NavigationMenuContextProviderProd;

type ItemValidationContextValue = {
	registerContent: () => () => void;
	registerTrigger: () => () => void;
};

const ItemValidationContext =
	createContext< ItemValidationContextValue | null >( null );

export function useItemValidationContext() {
	return useContext( ItemValidationContext );
}

function ItemValidationProviderDev( {
	children,
	value,
}: {
	children: ReactNode;
	value: unknown;
} ) {
	const { registerItemValue } = useNavigationMenuContext();
	const triggerCountRef = useRef( 0 );
	const contentCountRef = useRef( 0 );
	const scheduleValidation = useScheduleValidation( () => {
		if ( triggerCountRef.current > 0 && contentCountRef.current === 0 ) {
			warn( 'Trigger requires corresponding Content in the same Item.' );
		}
		if ( contentCountRef.current > 0 && triggerCountRef.current === 0 ) {
			warn( 'Content requires corresponding Trigger in the same Item.' );
		}
	} );

	const registerPart = useCallback(
		( part: 'content' | 'trigger' ) => {
			const countRef =
				part === 'trigger' ? triggerCountRef : contentCountRef;
			countRef.current += 1;
			scheduleValidation();

			return () => {
				countRef.current -= 1;
				scheduleValidation();
			};
		},
		[ scheduleValidation ]
	);

	useEffect( () => registerItemValue( value ), [ registerItemValue, value ] );
	useEffect( () => {
		scheduleValidation();
	}, [ scheduleValidation ] );

	const contextValue = useMemo(
		() => ( {
			registerContent: () => registerPart( 'content' ),
			registerTrigger: () => registerPart( 'trigger' ),
		} ),
		[ registerPart ]
	);

	return (
		<ItemValidationContext.Provider value={ contextValue }>
			{ children }
		</ItemValidationContext.Provider>
	);
}

function PassThroughProvider( { children }: { children: ReactNode } ) {
	return <>{ children }</>;
}

/**
 * In development, validates that an Item pairs each Trigger with Content.
 * In production, it only renders its children.
 */
export const ItemValidationProvider = VALIDATION_ENABLED
	? ItemValidationProviderDev
	: PassThroughProvider;

function FlyoutPlacementProviderDev( { children }: { children: ReactNode } ) {
	const partCountRef = useRef( 0 );
	const scheduleValidation = useScheduleValidation( () => {
		if ( partCountRef.current > 0 ) {
			warn(
				'Content requires a nested Root with orientation="vertical" around its parts.'
			);
		}
	} );
	const registerPart = useCallback( () => {
		partCountRef.current += 1;
		scheduleValidation();

		return () => {
			partCountRef.current -= 1;
		};
	}, [ scheduleValidation ] );

	return (
		<FlyoutPlacementContext.Provider value={ registerPart }>
			{ children }
		</FlyoutPlacementContext.Provider>
	);
}

/**
 * In development, warns when Content renders a List, Link, or Trigger
 * without a nested Root. Those parts would be styled and navigated by
 * keyboard as part of the outer menu. In production, it only renders its
 * children.
 */
export const FlyoutPlacementProvider = VALIDATION_ENABLED
	? FlyoutPlacementProviderDev
	: PassThroughProvider;

/**
 * Registers a part with the Content it is rendered in, when no nested Root
 * is in between.
 */
export function useFlyoutPlacementValidation() {
	const registerPart = useContext( FlyoutPlacementContext );

	useEffect( () => registerPart?.(), [ registerPart ] );
}
