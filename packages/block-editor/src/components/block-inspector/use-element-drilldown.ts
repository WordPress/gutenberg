import { useLayoutEffect, useRef } from '@wordpress/element';

export function getScrollableContainer(
	element: HTMLElement | null
): HTMLElement | null {
	let current = element?.parentElement ?? null;
	while ( current ) {
		const style =
			current.ownerDocument.defaultView?.getComputedStyle( current );
		if ( style?.overflowY === 'auto' || style?.overflowY === 'scroll' ) {
			return current;
		}
		current = current.parentElement;
	}
	return null;
}

export function useElementDrilldown(
	clientId: string,
	inspectedElement: string | null,
	savedScrollTop?: number
) {
	const mainInspectorRef = useRef< HTMLDivElement >( null );
	const savedScrollRef = useRef< {
		container: HTMLElement;
		top: number;
	} | null >( null );
	const drilledClientIdRef = useRef< string | null >( null );
	const lastElementRef = useRef< string | null >( null );

	useLayoutEffect( () => {
		if ( inspectedElement ) {
			if ( drilledClientIdRef.current !== clientId ) {
				const container = getScrollableContainer(
					mainInspectorRef.current
				);
				if ( container ) {
					savedScrollRef.current = {
						container,
						top: savedScrollTop ?? container.scrollTop,
					};
					container.scrollTop = 0;
				} else {
					savedScrollRef.current = null;
				}
			}
			drilledClientIdRef.current = clientId;
			lastElementRef.current = inspectedElement;
		} else if ( drilledClientIdRef.current ) {
			const wasSameClient = drilledClientIdRef.current === clientId;
			const elementName = lastElementRef.current;
			const savedScroll = savedScrollRef.current;
			drilledClientIdRef.current = null;
			lastElementRef.current = null;
			savedScrollRef.current = null;

			if ( wasSameClient ) {
				if ( savedScroll ) {
					savedScroll.container.scrollTop = savedScroll.top;
				}
				if ( elementName ) {
					mainInspectorRef.current
						?.querySelector< HTMLElement >(
							`[data-element="${ elementName }"]`
						)
						?.focus( { preventScroll: true } );
				}
			}
		}
	}, [ clientId, inspectedElement, savedScrollTop ] );

	return mainInspectorRef;
}
