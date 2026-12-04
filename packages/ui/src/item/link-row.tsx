import { mergeProps, useRender } from '@base-ui/react';
import clsx from 'clsx';
import { forwardRef, useEffect, useRef } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import warning from '@wordpress/warning';
import defenseStyles from '../utils/css/global-css-defense.module.css';
import focusStyles from '../utils/css/focus.module.scss';
import styles from './style.module.css';
import { useRow } from './use-row';
import type { LinkRowProps } from './types';

/**
 * A row that takes you somewhere. The whole row is the link.
 *
 * The link is an empty element that covers the row; it does not wrap the
 * row. Controls in `Item.Actions` sit above it, so nothing interactive is
 * nested and each control keeps its own target.
 *
 * `className` and `style` apply to the row. The `ref`, the `render` prop
 * and all other props apply to the link. Use `render` to compose the row
 * with a router link. Pass `aria-label`, `aria-labelledby` and
 * `aria-describedby` to the row, not to the `render` element, so that they
 * combine with the references of the row. Pass `target` to the row as well,
 * so that the row knows whether the link opens in a new tab.
 *
 * With `openInNewTab`, or with `target="_blank"`, the row tells assistive
 * technology that it opens in a new tab, and its `Item.Chevron` shows the
 * new-tab arrow.
 *
 * ```jsx
 * <Item.LinkRow href="/styles">
 * 	<Item.Label>Global Styles</Item.Label>
 * 	<Item.Description>Open typography and colors.</Item.Description>
 * 	<Item.Chevron />
 * </Item.LinkRow>
 * ```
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
		// An explicit target decides where the link opens, and so whether
		// the row says that it opens in a new tab.
		const resolvedTarget =
			target ?? ( openInNewTab ? '_blank' : undefined );
		const opensInNewTab = /^_blank$/i.test( resolvedTarget ?? '' );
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
					target: resolvedTarget,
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
				{ opensInNewTab && (
					// Hidden, so that it is read only as part of the name
					// of the link, which references it.
					<span id={ row.newTabNoticeId } hidden>
						{
							/* translators: accessibility text */
							__( '(opens in a new tab)' )
						}
					</span>
				) }
				{ children }
			</div>
		);
	}
);

LinkRow.displayName = 'Item.LinkRow';
