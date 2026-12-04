import clsx from 'clsx';
import { forwardRef, useEffect } from '@wordpress/element';
import { Text } from '../text';
import styles from './style.module.css';
import { useRowContext } from './context';
import type { MetaProps } from './types';
import { withId } from './with-id';

/**
 * Trailing status or detail, such as a `Badge` or a current value. In
 * `Item.LinkRow` and `Item.ButtonRow` it is also part of the accessible
 * description of the link or button.
 *
 * Keep it static. Interactive elements belong in `Item.Actions`.
 */
export const Meta = forwardRef< HTMLDivElement, MetaProps >( function ItemMeta(
	{ className, render, ...props },
	ref
) {
	const context = useRowContext( 'Meta' );
	const register = context?.register;
	const id = context?.isActivatable ? context.metaId : props.id;

	useEffect( () => register?.( 'meta' ), [ register ] );

	// A `Text`, so that a plain value has the typography of the
	// description and not the font of the page. A `div`, so that it can
	// hold block content.
	return (
		<Text
			ref={ ref }
			variant="body-sm"
			{ ...props }
			render={ withId( render ?? <div />, id ) }
			id={ id }
			className={ clsx( styles.meta, className ) }
		/>
	);
} );

Meta.displayName = 'Item.Meta';
