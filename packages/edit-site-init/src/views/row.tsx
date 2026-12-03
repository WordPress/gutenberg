import clsx from 'clsx';
import { useLayoutEffect, useRef, useState } from '@wordpress/element';
import { Link } from '@wordpress/route';
import { ThemeProvider } from '@wordpress/theme';
import { Badge, Icon, Text } from '@wordpress/ui';
import styles from './list.module.scss';

// Folds case and accents, so "cafe" finds "Café".
export const normalize = ( text: string ) =>
	text
		.normalize( 'NFD' )
		.replace( /\p{Diacritic}/gu, '' )
		.toLocaleLowerCase();

// Template and template part ids hold slashes, which a path may carry
// encoded or not.
export const decodePath = ( path: string ) => {
	try {
		return decodeURIComponent( path );
	} catch {
		return path;
	}
};

/*
 * The selected row's fill. The row becomes a surface of its own, seeded with
 * the strong neutral fill's value where the list is, so the text, badges and
 * controls in it take colours that work on that fill. The stylesheet exposes
 * the token's value as this property.
 */
const SELECTED_SEED = '--selected-seed';

// `ThemeProvider` seeds must be opaque sRGB colours, as tokens resolve to.
const isSeed = ( value: string ) =>
	/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test( value ) ||
	/^rgb\(\s*\d/i.test( value );

/**
 * A row in one of the rail's lists, which opens what it stands for in the
 * editor.
 *
 * @param props             Component props.
 * @param props.icon        The row's icon.
 * @param props.title       What the row opens.
 * @param props.meta        A note at the row's end, such as "Homepage".
 * @param props.badge       A status badge, such as "Draft".
 * @param props.badgeIntent The badge's intent, "draft" unless given.
 * @param props.level       How deep in a tree the row is, 1 at the top.
 * @param props.isCurrent   Whether the editor shows what the row opens.
 * @param props.to          The route the row opens.
 * @param props.onSelect    Called with `to` when the row is selected.
 * @param props.action      A control for the row, such as a settings button.
 */
export function Row( {
	icon,
	title,
	meta,
	badge,
	badgeIntent = 'draft',
	level = 1,
	isCurrent,
	to,
	onSelect,
	action,
}: {
	icon: React.JSX.Element;
	title: string;
	meta?: string;
	badge?: string;
	badgeIntent?: 'draft' | 'informational';
	level?: number;
	isCurrent: boolean;
	to: string;
	onSelect: ( to: string ) => void;
	/**
	 * A button can't sit inside the link, so it's laid over the row's end,
	 * and the row still spans the list.
	 */
	action?: React.ReactNode;
} ) {
	const itemRef = useRef< HTMLLIElement >( null );
	const [ seed, setSeed ] = useState< string | null >( null );
	// Read where the row sits, outside its own surface.
	useLayoutEffect( () => {
		if ( ! isCurrent || ! itemRef.current ) {
			return;
		}
		const value = getComputedStyle( itemRef.current )
			.getPropertyValue( SELECTED_SEED )
			.trim();
		if ( isSeed( value ) && value !== seed ) {
			setSeed( value );
		}
	}, [ isCurrent, seed ] );

	return (
		<li
			ref={ itemRef }
			className={ clsx( styles.item, {
				[ styles[ 'has-action' ] ]: !! action,
				[ styles[ 'is-current' ] ]: isCurrent,
			} ) }
		>
			{ /*
			 * Every row has a provider, so selecting one changes only its
			 * seed and never remounts the link, which would lose focus.
			 * Without a seed it inherits the list's theme.
			 */ }
			<ThemeProvider
				color={ isCurrent && seed ? { background: seed } : undefined }
			>
				{ /*
				 * A link, so the route preloads its data while the pointer
				 * rests on the row, and it can open in a new tab.
				 */ }
				<Link
					to={ to }
					className={ clsx( styles.row, {
						[ styles[ 'is-current' ] ]: isCurrent,
					} ) }
					style={ { '--level': level } as React.CSSProperties }
					aria-current={ isCurrent ? 'page' : undefined }
					onClick={ ( event: React.MouseEvent ) => {
						// A modified click opens a new tab, and this one stays.
						if (
							! event.metaKey &&
							! event.ctrlKey &&
							! event.shiftKey &&
							! event.altKey
						) {
							onSelect( to );
						}
					} }
				>
					<Icon className={ styles.icon } icon={ icon } size={ 20 } />
					<Text className={ styles.title }>{ title }</Text>
					{ meta && (
						<Text variant="body-sm" className={ styles.meta }>
							{ meta }
						</Text>
					) }
					{ badge && (
						<Badge
							intent={ badgeIntent }
							className={ styles.badge }
						>
							{ badge }
						</Badge>
					) }
				</Link>
				{ action && <div className={ styles.action }>{ action }</div> }
			</ThemeProvider>
		</li>
	);
}
