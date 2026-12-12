import {
	Children,
	Fragment,
	cloneElement,
	isValidElement,
} from '@wordpress/element';
import type { ReactElement, ReactNode } from 'react';
import styles from './style.module.css';
import { Actions } from './actions';
import { Description } from './description';
import { Label } from './label';
import { Meta } from './meta';
import { Visual } from './visual';
import type { RowPart } from './context';

/** The parts that the row places, and the block each one goes in. */
const PLACES = new Map< unknown, { part: RowPart; slot: Slot } >( [
	[ Visual, { part: 'visual', slot: 'visual' } ],
	[ Label, { part: 'label', slot: 'text' } ],
	[ Description, { part: 'description', slot: 'text' } ],
	[ Meta, { part: 'meta', slot: 'end' } ],
	[ Actions, { part: 'actions', slot: 'end' } ],
] );

type Slot = 'visual' | 'text' | 'end' | 'other';

/** The order of the parts inside their block, whatever their source order. */
const ORDER: RowPart[] = [
	'visual',
	'label',
	'description',
	'meta',
	'actions',
];

/**
 * The children of a row, flattened through fragments and arrays. A child of
 * a fragment gets the key of the fragment as a prefix, so that keys stay
 * unique.
 *
 * @param children The children of the row.
 * @param prefix   The key of the fragment the children come from.
 */
function flatten( children: ReactNode, prefix = '' ): ReactNode[] {
	return Children.toArray( children ).flatMap( ( child ) => {
		if ( ! isValidElement( child ) ) {
			return [ child ];
		}

		const keyed = prefix
			? cloneElement( child, { key: `${ prefix }${ child.key }` } )
			: child;

		if ( child.type === Fragment ) {
			return flatten(
				( child.props as { children?: ReactNode } ).children,
				`${ keyed.key }/`
			);
		}

		return [ keyed ];
	} );
}

/**
 * Sorts the children of a row into the blocks of its layout:
 *
 * - The visual, at the start of the row.
 * - The flow, which holds the text (label and description) and the end
 *   (meta and actions). The end sits beside the text while the label fits
 *   on one line next to it, and wraps under the label as a whole when it
 *   does not.
 *
 * The parts are found by their component, so they must be direct children
 * of the row, or inside fragments. Other children go at the end of the
 * flow.
 *
 * @param children The children of the row.
 */
export function arrange( children: ReactNode ) {
	const slots: Record< Slot, ReactNode[] > = {
		visual: [],
		text: [],
		end: [],
		other: [],
	};
	const found = new Set< RowPart >();

	const placed = flatten( children ).map( ( child ) => {
		const place = isValidElement( child )
			? PLACES.get( ( child as ReactElement ).type )
			: undefined;

		if ( place ) {
			found.add( place.part );
		}

		return { child, place };
	} );

	placed
		// Stable, so that two parts of the same kind keep their order.
		.sort(
			( a, b ) =>
				( a.place ? ORDER.indexOf( a.place.part ) : ORDER.length ) -
				( b.place ? ORDER.indexOf( b.place.part ) : ORDER.length )
		)
		.forEach( ( { child, place } ) =>
			slots[ place?.slot ?? 'other' ].push( child )
		);

	const content = (
		<>
			{ slots.visual }
			<div className={ styles.flow }>
				{ slots.text.length > 0 && (
					<div className={ styles.text }>{ slots.text }</div>
				) }
				{ slots.end.length > 0 && (
					<div className={ styles.end }>{ slots.end }</div>
				) }
				{ slots.other }
			</div>
		</>
	);

	return { content, found };
}
