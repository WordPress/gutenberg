import { mergeProps, useRender } from '@base-ui/react';
import clsx from 'clsx';
import { forwardRef, useEffect, useRef } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { arrowUpRight, chevronRight } from '@wordpress/icons';
import warning from '@wordpress/warning';
import { Icon } from '../icon';
import defenseStyles from '../utils/css/global-css-defense.module.css';
import focusStyles from '../utils/css/focus.module.scss';
import {
	getOpensInNewTab,
	hasExplicitName,
	useNewTabDescription,
} from '../utils/new-tab';
import styles from './style.module.css';
import { useRow } from './use-row';
import type { LinkRowProps } from './types';

/**
 * A row that takes you somewhere. The whole row is the link. Controls in
 * `Item.Actions` sit beside the link, not inside it.
 *
 * The row ends in a chevron, or in the new-tab arrow when the link opens in
 * a new tab. It comes after `Item.Actions`, at the very end of the row.
 *
 * `className` and `style` go to the row. Everything else, including `ref`
 * and `render`, goes to the link: use `render` for a router link. Pass
 * `target`, `title`, and the `aria-*` props to the row, not to the `render`
 * element, so the row can combine them with its own.
 */
export const LinkRow = forwardRef< HTMLAnchorElement, LinkRowProps >(
	function ItemLinkRow(
		{
			children,
			className,
			density,
			openInNewTab = false,
			render,
			style,
			target,
			...props
		},
		ref
	) {
		const opensInNewTab = getOpensInNewTab( target, openInNewTab );
		const isNewTabDescribed = opensInNewTab && hasExplicitName( props );
		const linkRef = useRef< HTMLAnchorElement >( null );

		// The rendered link, and not the props, tells whether there is a
		// destination: a `render` element may or may not supply one, and an
		// empty `href` is a link to the current document.
		useEffect( () => {
			if (
				process.env.NODE_ENV !== 'production' &&
				linkRef.current &&
				! linkRef.current.hasAttribute( 'href' )
			) {
				warning(
					'Item.LinkRow: pass an `href`, or a `render` prop that supplies one. Without it the row is not a link, and keyboard users cannot reach it.'
				);
			}
		} );

		const row = useRow( {
			isActivatable: true,
			opensInNewTab,
			density,
			// The row reads the naming props, and its labelling is applied
			// after the consumer props, so they need no separate handling.
			aria: props,
		} );
		const newTabDescription = useNewTabDescription( {
			isDescribed: isNewTabDescribed,
			'aria-describedby': row.labelling[ 'aria-describedby' ],
			'aria-description': ( props as { 'aria-description'?: string } )[
				'aria-description'
			],
			title: props.title,
		} );

		const link = useRender( {
			defaultTagName: 'a',
			render,
			ref: [ ref, linkRef ],
			props: mergeProps< 'a' >(
				{
					// The link is empty, so a dragged copy would carry no
					// text. A consumer can still allow dragging.
					draggable: false,
				},
				props,
				row.labelling,
				{
					'aria-describedby': newTabDescription[ 'aria-describedby' ],
					target: target ?? ( openInNewTab ? '_blank' : undefined ),
					className: clsx(
						defenseStyles.a,
						focusStyles[ 'outset-ring--focus-except-active' ],
						styles.surface
					),
				}
			),
		} );

		return row.wrap(
			<div className={ clsx( row.className, className ) } style={ style }>
				{ link }
				{ opensInNewTab && ! isNewTabDescribed && (
					// Hidden, so that it is read only as part of the name
					// of the link, which references it.
					<span id={ row.newTabNoticeId } hidden>
						{
							/* translators: accessibility text */
							__( '(opens in a new tab)' )
						}
					</span>
				) }
				{ newTabDescription.notice }
				{ row.layout( children ) }
				<Icon
					icon={ opensInNewTab ? arrowUpRight : chevronRight }
					className={ styles.chevron }
				/>
			</div>
		);
	}
);

LinkRow.displayName = 'Item.LinkRow';
