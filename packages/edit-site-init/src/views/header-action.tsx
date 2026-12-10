import type { ReactNode } from 'react';
import { createPortal, useLayoutEffect, useState } from '@wordpress/element';

/**
 * Shows its children in the header of the editor panel the view is open in,
 * beside the view's title, such as a view's Add button.
 *
 * The site's views don't depend on the editor, so this finds the header in
 * the page around the view rather than through the editor's components.
 *
 * @param props          Component props.
 * @param props.children The buttons to show in the header.
 */
export function HeaderAction( { children }: { children: ReactNode } ) {
	const [ marker, setMarker ] = useState< HTMLElement | null >( null );
	const [ target, setTarget ] = useState< Element | null >( null );

	useLayoutEffect( () => {
		setTarget(
			marker
				?.closest( '.editor-rail-panel' )
				?.querySelector( '.editor-rail-panel__header-actions' ) ?? null
		);
	}, [ marker ] );

	return (
		<>
			<span ref={ setMarker } hidden />
			{ target && createPortal( children, target ) }
		</>
	);
}
