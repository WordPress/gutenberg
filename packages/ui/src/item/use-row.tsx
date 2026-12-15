import clsx from 'clsx';
import {
	useCallback,
	useContext,
	useEffect,
	useId,
	useMemo,
	useRef,
	useState,
} from '@wordpress/element';
import warning from '@wordpress/warning';
import type { ReactElement, ReactNode } from 'react';
import fullBleedStyles from '../utils/css/full-bleed.module.css';
import defenseStyles from '../utils/css/global-css-defense.module.css';
import resetStyles from '../utils/css/resets.module.css';
import styles from './style.module.css';
import { arrange } from './arrange';
import { GroupContext, RowContext } from './context';
import type { RowContextValue, RowPart } from './context';
import type { Density } from './types';

/** The component names of the parts, for the warnings. */
const PART_NAMES: Record< RowPart, string > = {
	visual: 'Visual',
	label: 'Label',
	description: 'Description',
	meta: 'Meta',
	actions: 'Actions',
};

function join( ...ids: ( string | false | undefined )[] ) {
	return ids.filter( Boolean ).join( ' ' ) || undefined;
}

/**
 * The naming props of a link or button row. As in `Menu`, an explicit name
 * replaces the label, and an explicit description joins the row's own.
 */
type AriaProps = {
	'aria-label'?: string;
	'aria-labelledby'?: string;
	'aria-describedby'?: string;
};

type RowOptions = {
	/**
	 * Whether the row itself is a link or a button.
	 */
	isActivatable: boolean;
	/**
	 * Whether the row is a link that opens in a new tab.
	 */
	opensInNewTab?: boolean;
	density?: Density;
	aria?: AriaProps;
};

/**
 * What the three rows share: the context of their parts, the labelling of
 * their control, their classes, and their list item inside a group.
 */
export function useRow( {
	isActivatable,
	opensInNewTab = false,
	density = 'default',
	aria = {},
}: RowOptions ) {
	const group = useContext( GroupContext );
	// A blank naming prop names nothing, so it counts as absent.
	const ariaLabel = aria[ 'aria-label' ]?.trim()
		? aria[ 'aria-label' ]
		: undefined;
	const ariaLabelledBy = aria[ 'aria-labelledby' ]?.trim()
		? aria[ 'aria-labelledby' ]
		: undefined;

	const id = useId();
	const labelId = `${ id }-label`;
	const descriptionId = `${ id }-description`;
	const metaId = `${ id }-meta`;
	const newTabNoticeId = `${ id }-new-tab`;

	// In refs, not in state: they only feed the warnings. The parts that
	// have mounted, and the parts that the row found among its children.
	const mountedRef = useRef( new Set< RowPart >() );
	const foundRef = useRef( new Set< RowPart >() );
	// In state, because the control references them. The reference appears
	// one render after they mount, so a control focused on mount, or
	// rendered on the server without hydration, has no description until
	// then. Referencing the ids up front would fail accessibility checks in
	// rows without a description.
	const [ parts, setParts ] = useState( {
		description: false,
		meta: false,
	} );

	const register = useCallback(
		( part: RowPart ) => {
			const mounted = mountedRef.current;
			mounted.add( part );
			// A static row references neither, so it skips the render.
			const isReferenced =
				isActivatable && ( part === 'description' || part === 'meta' );

			if ( isReferenced ) {
				setParts( ( current ) => ( { ...current, [ part ]: true } ) );
			}

			return () => {
				mounted.delete( part );

				if ( isReferenced ) {
					setParts( ( current ) => ( {
						...current,
						[ part ]: false,
					} ) );
				}
			};
		},
		[ isActivatable ]
	);

	const hasExplicitName = !! ( ariaLabel || ariaLabelledBy );

	// After every render, so a label removed later is noticed too. The
	// parts' effects run first, so a label has registered by now.
	useEffect( () => {
		if (
			process.env.NODE_ENV !== 'production' &&
			isActivatable &&
			! hasExplicitName &&
			! mountedRef.current.has( 'label' )
		) {
			warning(
				'Item: an <Item.LinkRow> or <Item.ButtonRow> needs an <Item.Label>. Without it the link or button of the row has no accessible name.'
			);
		}

		if ( process.env.NODE_ENV !== 'production' ) {
			for ( const part of mountedRef.current ) {
				if ( ! foundRef.current.has( part ) ) {
					warning(
						`Item: render <Item.${ PART_NAMES[ part ] }> as a direct child of its row, or inside a fragment. Inside another component, the row cannot find it, so it is not laid out with the other parts.`
					);
				}
			}
		}
	} );

	const context = useMemo< RowContextValue >(
		() => ( {
			labelId,
			descriptionId,
			metaId,
			register,
			isActivatable,
		} ),
		[ labelId, descriptionId, metaId, register, isActivatable ]
	);

	/**
	 * The name and description of the control of a link or button row. The
	 * control is empty, so both come from the parts beside it.
	 */
	const labelling = {
		'aria-label': ariaLabel,
		'aria-labelledby':
			ariaLabelledBy ||
			( hasExplicitName
				? undefined
				: // The new-tab notice is part of the name, as it is in `Link`.
					join( labelId, opensInNewTab && newTabNoticeId ) ),
		'aria-describedby': join(
			aria[ 'aria-describedby' ],
			// An explicit name replaces the notice, so it moves here.
			hasExplicitName && opensInNewTab && newTabNoticeId,
			parts.description && descriptionId,
			parts.meta && metaId
		),
	};

	const className = clsx(
		defenseStyles.div,
		resetStyles[ 'box-sizing' ],
		styles.row,
		fullBleedStyles.row,
		// Inside a group, the row inherits the density of the group.
		! group && styles[ `is-${ density }` ],
		isActivatable && styles[ 'is-activatable' ],
		// Inside a group, the group or the list item draws the frame.
		! group && styles[ 'has-frame' ],
		! group && fullBleedStyles.frame
	);

	// Inside a group the row wears a list item. On its own it does not.
	function wrap( row: ReactElement ) {
		const content = (
			<RowContext.Provider value={ context }>{ row }</RowContext.Provider>
		);

		if ( ! group ) {
			return content;
		}

		return (
			<li
				className={ clsx(
					defenseStyles.li,
					styles.listitem,
					fullBleedStyles.item,
					group === 'detached' && styles[ 'has-frame' ]
				) }
			>
				{ /*
				 * A row further down, such as in a popup opened from
				 * `Item.Actions`, is not an item of this list. Context
				 * crosses portals, so it is reset here.
				 */ }
				<GroupContext.Provider value={ null }>
					{ content }
				</GroupContext.Provider>
			</li>
		);
	}

	/**
	 * Lays out the children of the row. See `arrange`.
	 *
	 * @param children The children of the row.
	 */
	function layout( children: ReactNode ) {
		const { content, found } = arrange( children );
		foundRef.current = found;
		return content;
	}

	return { className, labelling, layout, newTabNoticeId, wrap };
}
