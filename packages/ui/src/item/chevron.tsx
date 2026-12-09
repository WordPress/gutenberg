import clsx from 'clsx';
import { forwardRef, useEffect } from '@wordpress/element';
import { arrowUpRight, chevronRight } from '@wordpress/icons';
import warning from '@wordpress/warning';
import { Icon } from '../icon';
import styles from './style.module.css';
import { useRowContext } from './context';
import type { ChevronProps } from './types';

/**
 * Shows that the row takes users to another page or view. It becomes the
 * new-tab arrow when the link opens in a new tab, and mirrors in
 * right-to-left languages.
 *
 * Add it to every `Item.LinkRow`, and to an `Item.ButtonRow` that opens a
 * view in place, such as a drill-down panel. Leave it out of an
 * `Item.ContentRow`, of a button row that runs a command or opens a popup,
 * and of rows with `Item.Actions`: both take the same place, so the row
 * hides it.
 */
export const Chevron = forwardRef< SVGSVGElement, ChevronProps >(
	function ItemChevron( { className, ...props }, ref ) {
		const context = useRowContext( 'Chevron' );
		const register = context?.register;
		const isActivatable = context?.isActivatable;

		useEffect( () => register?.( 'chevron' ), [ register ] );

		useEffect( () => {
			if (
				process.env.NODE_ENV !== 'production' &&
				isActivatable === false
			) {
				warning(
					'Item.Chevron: a content row does not take users anywhere. Use Item.LinkRow or Item.ButtonRow for a row that does, or leave the chevron out.'
				);
			}
		}, [ isActivatable ] );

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
