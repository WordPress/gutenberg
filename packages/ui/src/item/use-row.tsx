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
import type { ReactElement } from 'react';
import fullBleedStyles from '../utils/css/full-bleed.module.css';
import defenseStyles from '../utils/css/global-css-defense.module.css';
import resetStyles from '../utils/css/resets.module.css';
import styles from './style.module.css';
import { GroupContext, RowContext } from './context';
import type { RowContextValue, RowPart } from './context';
import type { Density } from './types';

function join( ...ids: ( string | false | undefined )[] ) {
	return ids.filter( Boolean ).join( ' ' ) || undefined;
}

/**
 * The naming props a consumer can pass to a link or button row. They
 * follow the precedence of `Menu`: an explicit name replaces the label, and
 * an explicit description is added to the description and meta of the row.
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
 * What the three kinds of row share: the context for their parts, the
 * labelling of their control, their class names, and the list item they
 * wear inside a group.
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

	// The label, the actions and the chevron are tracked in a ref, not in
	// state. Nothing is rendered from them; they only feed the warnings.
	const mountedRef = useRef( {
		label: false,
		actions: false,
		chevron: false,
	} );
	// The description and the meta are in state: the control of the row
	// references them. So the reference appears on the render after they
	// mount, not on the first one. A control focused on mount, or rendered
	// on the server without hydration, has no description until then. This
	// is accepted for now: referencing ids that may not exist would fail
	// accessibility checks for rows without a description.
	const [ parts, setParts ] = useState( {
		description: false,
		meta: false,
	} );

	const register = useCallback(
		( part: RowPart ) => {
			if ( part === 'description' || part === 'meta' ) {
				// A static row does not reference its description and
				// meta, so it does not need to render again when they
				// mount.
				if ( ! isActivatable ) {
					return () => {};
				}

				setParts( ( current ) => ( { ...current, [ part ]: true } ) );
				return () =>
					setParts( ( current ) => ( {
						...current,
						[ part ]: false,
					} ) );
			}

			const mounted = mountedRef.current;
			mounted[ part ] = true;

			if (
				process.env.NODE_ENV !== 'production' &&
				mounted.actions &&
				mounted.chevron
			) {
				warning(
					'Item.Chevron: a row that holds controls does not show its chevron. Leave Item.Chevron out of a row that has Item.Actions.'
				);
			}

			return () => {
				mounted[ part ] = false;
			};
		},
		[ isActivatable ]
	);

	const hasExplicitName = !! ( ariaLabel || ariaLabelledBy );

	// After every render, so that a label removed later is noticed too. The
	// effects of the parts run before this one, so the label has registered
	// itself by now if the row has one.
	useEffect( () => {
		if (
			process.env.NODE_ENV !== 'production' &&
			isActivatable &&
			! hasExplicitName &&
			! mountedRef.current.label
		) {
			warning(
				'Item: an <Item.LinkRow> or <Item.ButtonRow> needs an <Item.Label>. Without it the link or button of the row has no accessible name.'
			);
		}
	} );

	const context = useMemo< RowContextValue >(
		() => ( {
			labelId,
			descriptionId,
			metaId,
			register,
			isActivatable,
			opensInNewTab,
		} ),
		[
			labelId,
			descriptionId,
			metaId,
			register,
			isActivatable,
			opensInNewTab,
		]
	);

	/**
	 * What names and describes the control of an activatable row. The
	 * control is an empty element that covers the row, so both come from
	 * the parts rendered beside it.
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
			// An explicit name replaces the notice, so it is kept as a
			// description instead.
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

	// Inside a group the row is one of a list, so it wears a list item.
	// On its own it is only the row.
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
				 * The group ends at its list items. A row rendered further
				 * down, such as in a popup opened from `Item.Actions`, is
				 * not an item of this list. React passes context through
				 * portals, so it has to be reset here.
				 */ }
				<GroupContext.Provider value={ null }>
					{ content }
				</GroupContext.Provider>
			</li>
		);
	}

	return { className, labelling, newTabNoticeId, wrap };
}
