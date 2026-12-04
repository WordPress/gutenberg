import { mergeProps, useRender } from '@base-ui/react';
import clsx from 'clsx';
import { forwardRef } from '@wordpress/element';
import defenseStyles from '../utils/css/global-css-defense.module.css';
import styles from './style.module.css';
import type { MediaProps } from './types';

/**
 * A leading icon, thumbnail or swatch. Assistive technology skips it.
 */
export const Media = forwardRef< HTMLSpanElement, MediaProps >(
	function ItemMedia( { render, ...props }, ref ) {
		return useRender( {
			defaultTagName: 'span',
			render,
			ref,
			props: mergeProps< 'span' >(
				{
					'aria-hidden': true,
					className: clsx( defenseStyles.span, styles.media ),
				},
				props
			),
		} );
	}
);

Media.displayName = 'Item.Media';
