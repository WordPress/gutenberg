import { mergeProps, useRender } from '@base-ui/react';
import clsx from 'clsx';
import { forwardRef, useContext, useEffect } from '@wordpress/element';
import defenseStyles from '../utils/css/global-css-defense.module.css';
import styles from './style.module.css';
import { RowContext } from './context';
import type { VisualProps } from './types';

/**
 * A leading icon, thumbnail or swatch. Assistive technology skips it.
 */
export const Visual = forwardRef< HTMLSpanElement, VisualProps >(
	function ItemVisual( { render, ...props }, ref ) {
		const register = useContext( RowContext )?.register;

		useEffect( () => register?.( 'visual' ), [ register ] );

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
