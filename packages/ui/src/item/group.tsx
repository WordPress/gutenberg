import { mergeProps, useRender } from '@base-ui/react';
import clsx from 'clsx';
import { forwardRef, useMemo, useRef } from '@wordpress/element';
import fullBleedStyles from '../utils/css/full-bleed.module.css';
import defenseStyles from '../utils/css/global-css-defense.module.css';
import resetStyles from '../utils/css/resets.module.css';
import styles from './style.module.css';
import { GroupContext, SortableContext } from './context';
import type { SortableContextValue } from './context';
import type { GroupProps } from './types';

/**
 * A list of rows: any mix of `Item.LinkRow`, `Item.ButtonRow` and
 * `Item.ContentRow`. Name it with `aria-label` or `aria-labelledby`.
 *
 * With `onReorder`, users can sort the rows with the `Item.ReorderHandle`
 * of each row.
 */
export const Group = forwardRef< HTMLUListElement, GroupProps >(
	function ItemGroup(
		{
			density = 'default',
			onReorder,
			render,
			variant = 'joined',
			...restProps
		},
		ref
	) {
		const listRef = useRef< HTMLUListElement >( null );

		const sortable = useMemo< SortableContextValue | null >(
			() => ( onReorder ? { listRef, density, onReorder } : null ),
			[ density, onReorder ]
		);

		const element = useRender( {
			defaultTagName: 'ul',
			render,
			ref: [ ref, listRef ],
			props: mergeProps< 'ul' >(
				{
					// Safari drops list semantics when the markers are
					// removed, so the role has to be stated.
					role: 'list',
					className: clsx(
						defenseStyles.ul,
						resetStyles[ 'box-sizing' ],
						styles.group,
						styles[ `is-${ density }` ],
						styles[ `is-${ variant }` ],
						variant === 'joined' && styles[ 'has-frame' ],
						variant === 'joined' && fullBleedStyles.frame,
						variant === 'joined' && fullBleedStyles.joined
					),
				},
				restProps
			),
		} );

		return (
			<GroupContext.Provider value={ variant }>
				<SortableContext.Provider value={ sortable }>
					{ element }
				</SortableContext.Provider>
			</GroupContext.Provider>
		);
	}
);

Group.displayName = 'Item.Group';
