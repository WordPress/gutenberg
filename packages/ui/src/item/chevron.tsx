import clsx from 'clsx';
import { forwardRef, useEffect } from '@wordpress/element';
import { arrowUpRight, chevronRight } from '@wordpress/icons';
import { Icon } from '../icon';
import styles from './style.module.css';
import { useRowContext } from './context';
import type { ChevronProps } from './types';

/**
 * The glyph that says the row takes you somewhere. In an `Item.LinkRow`
 * that opens in a new tab, it shows the new-tab arrow in place of the
 * chevron. Hidden from assistive technology, and mirrored in right-to-left
 * languages.
 *
 * Do not use it in a row that has `Item.Actions`. The row hides it there:
 * the two take the same place, and next to a control, the glyph would read
 * as belonging to that control.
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
