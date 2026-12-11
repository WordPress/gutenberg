import { mergeProps, useRender } from '@base-ui/react';
import clsx from 'clsx';
import { forwardRef } from '@wordpress/element';
import defenseStyles from '../utils/css/global-css-defense.module.css';
import styles from './style.module.css';
import type { VisualProps } from './types';

/**
 * A leading icon, thumbnail or swatch. Assistive technology skips it.
 */
export const Visual = forwardRef< HTMLSpanElement, VisualProps >(
	function ItemVisual( { render, ...props }, ref ) {
		return useRender( {
			defaultTagName: 'span',
			render,
			ref,
			props: mergeProps< 'span' >(
				{
					'aria-hidden': true,
					className: clsx( defenseStyles.span, styles.visual ),
				},
				props
			),
		} );
	}
);

Visual.displayName = 'Item.Visual';
