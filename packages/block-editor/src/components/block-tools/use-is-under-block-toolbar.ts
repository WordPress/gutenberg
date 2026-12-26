import { useState } from '@wordpress/element';
import { useRefEffect } from '@wordpress/compose';

/**
 * POC: tells whether the block toolbar covers any part of an element. Popovers
 * move by rewriting their styles, so those changes are what gets watched.
 *
 * @return A ref for the element, and whether it is covered.
 */
export default function useIsUnderBlockToolbar() {
	const [ isCovered, setIsCovered ] = useState( false );
	const ref = useRefEffect< HTMLElement >( ( node ) => {
		const { ownerDocument } = node;
		const view = ownerDocument.defaultView!;
		let frame: number | undefined;

		function measure() {
			frame = undefined;
			const own = node.getBoundingClientRect();
			const toolbars = ownerDocument.querySelectorAll(
				'.block-editor-block-contextual-toolbar'
			);
			setIsCovered(
				Array.from( toolbars ).some( ( toolbar ) => {
					const rect = toolbar.getBoundingClientRect();
					return (
						rect.left < own.right &&
						rect.right > own.left &&
						rect.top < own.bottom &&
						rect.bottom > own.top
					);
				} )
			);
		}
		function schedule() {
			frame ??= view.requestAnimationFrame( measure );
		}

		const observer = new view.MutationObserver( schedule );
		observer.observe( ownerDocument.body, {
			attributes: true,
			attributeFilter: [ 'style', 'class' ],
			childList: true,
			subtree: true,
		} );
		view.addEventListener( 'resize', schedule );
		schedule();

		return () => {
			observer.disconnect();
			view.removeEventListener( 'resize', schedule );
			if ( frame ) {
				view.cancelAnimationFrame( frame );
			}
		};
	}, [] );

	return [ ref, isCovered ] as const;
}
