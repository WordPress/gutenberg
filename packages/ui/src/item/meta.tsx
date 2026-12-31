import clsx from 'clsx';
import { forwardRef, useEffect } from '@wordpress/element';
import { Text } from '../text';
import styles from './style.module.css';
import { useRowContext } from './context';
import type { MetaProps } from './types';
import { withId } from './with-id';

/**
 * A status or value at the end of the row, such as a `Badge`. Keep it
 * static: controls go in `Item.Actions`.
 */
export const Meta = forwardRef< HTMLDivElement, MetaProps >( function ItemMeta(
	{ className, render, ...props },
	ref
) {
	const context = useRowContext( 'Meta' );
	const register = context?.register;
	const id = context?.isActivatable ? context.metaId : props.id;

	useEffect( () => register?.( 'meta' ), [ register ] );

	// A `Text`, so a plain value gets the description's typography. A
	// `div`, so it can hold block content.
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
