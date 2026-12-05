import clsx from 'clsx';
import { forwardRef, useEffect } from '@wordpress/element';
import { arrowUpRight, chevronRight } from '@wordpress/icons';
import { Icon } from '../icon';
import styles from './style.module.css';
import { useRowContext } from './context';
import type { ChevronProps } from './types';

/**
 * Shows that the row takes you somewhere. It becomes the new-tab arrow when
 * the link opens in a new tab, and mirrors in right-to-left languages.
 *
 * Leave it out of rows with `Item.Actions`: both take the same place, so
 * the row hides it.
 */
export const Chevron = forwardRef< SVGSVGElement, ChevronProps >(
	function ItemChevron( { className, ...props }, ref ) {
		const context = useRowContext( 'Chevron' );
		const register = context?.register;

		useEffect( () => register?.( 'chevron' ), [ register ] );

		return (
			<Icon
				ref={ ref }
				icon={ context?.opensInNewTab ? arrowUpRight : chevronRight }
				className={ clsx( styles.chevron, className ) }
				{ ...props }
			/>
		);
	}
);

Chevron.displayName = 'Item.Chevron';
