import { useLayoutEffect, useRef } from '@wordpress/element';
import { getAdminBar } from './admin-bar';

/**
 * Marks the admin bar as having the design system's tokens, for the page's
 * stylesheet to draw it with them.
 */
const THEMED_CLASS = 'has-wpds-tokens';

/**
 * Gives the admin bar the design system's tokens for the chrome's colors.
 *
 * The admin bar is server-rendered, outside the application, so it can't
 * sit inside a `ThemeProvider`. This renders nothing of its own: it copies
 * the tokens of the provider around it onto the admin bar, where the page's
 * stylesheet uses them.
 *
 * @param props       Component props.
 * @param props.color The seeds of the provider around it. The tokens are
 *                    copied again when they change.
 */
export function AdminBarTheme( { color }: { color: object } ) {
	const ref = useRef< HTMLSpanElement >( null );

	useLayoutEffect( () => {
		const adminBar = getAdminBar();
		// The provider keeps its tokens on the element it wraps its
		// children in.
		const provider = ref.current?.parentElement;
		if ( ! adminBar || ! provider ) {
			return;
		}
		const tokens = Array.from( provider.style ).filter( ( name ) =>
			name.startsWith( '--' )
		);
		tokens.forEach( ( name ) => {
			adminBar.style.setProperty(
				name,
				provider.style.getPropertyValue( name )
			);
		} );
		adminBar.classList.add( THEMED_CLASS );
		return () => {
			tokens.forEach( ( name ) => adminBar.style.removeProperty( name ) );
			adminBar.classList.remove( THEMED_CLASS );
		};
	}, [ color ] );

	return <span ref={ ref } hidden />;
}
