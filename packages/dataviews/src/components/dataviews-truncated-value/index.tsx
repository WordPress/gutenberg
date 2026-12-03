import type { ReactNode } from 'react';
import clsx from 'clsx';
import { Button } from '@wordpress/components';
import { useIsomorphicLayoutEffect } from '@wordpress/compose';
import { createContext, useContext, useId, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';

/**
 * Whether the field values rendered inside are clamped to a few lines. The
 * table layout sets it for the cells of its columns. Elsewhere values keep
 * their own layout, so the same render works in every layout.
 */
export const TruncateValuesContext = createContext( false );

function useIsClamped(
	element: HTMLElement | null,
	isExpanded: boolean,
	content: ReactNode
) {
	const [ isClamped, setIsClamped ] = useState( false );

	useIsomorphicLayoutEffect( () => {
		// An expanded value shows all of its lines, so there is nothing to
		// measure until it is clamped again.
		if ( ! element || isExpanded ) {
			return;
		}

		const measure = () =>
			setIsClamped( element.scrollHeight > element.clientHeight );

		measure();

		// The column width follows the window and the other rows, so the
		// value can need more lines without its own content changing.
		const resizeObserver =
			typeof ResizeObserver === 'function'
				? new ResizeObserver( measure )
				: undefined;
		resizeObserver?.observe( element );

		return () => resizeObserver?.disconnect();
	}, [ element, isExpanded, content ] );

	return isClamped;
}

interface TruncatedValueProps {
	/**
	 * The value, as shown in the cell.
	 */
	children: ReactNode;
}

/**
 * Clamps a field value to a few lines when it is longer, and adds a button
 * that shows the rest of the value in place. Outside of
 * `TruncateValuesContext`, it renders the value as is.
 */
export default function TruncatedValue( { children }: TruncatedValueProps ) {
	const shouldTruncate = useContext( TruncateValuesContext );
	const [ element, setElement ] = useState< HTMLDivElement | null >( null );
	const [ isExpanded, setIsExpanded ] = useState( false );
	const isClamped = useIsClamped( element, isExpanded, children );
	const id = useId();

	if ( ! shouldTruncate ) {
		return <>{ children }</>;
	}

	return (
		<div className="dataviews-truncated-value">
			<div
				ref={ setElement }
				id={ id }
				className={ clsx( 'dataviews-truncated-value__text', {
					'is-expanded': isExpanded,
				} ) }
			>
				{ children }
			</div>
			{ ( isClamped || isExpanded ) && (
				<Button
					className="dataviews-truncated-value__toggle"
					variant="link"
					aria-expanded={ isExpanded }
					aria-controls={ id }
					onClick={ () => setIsExpanded( ! isExpanded ) }
				>
					{ isExpanded ? __( 'Show less' ) : __( 'Show more' ) }
				</Button>
			) }
		</div>
	);
}
