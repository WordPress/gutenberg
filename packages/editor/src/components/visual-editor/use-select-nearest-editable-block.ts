import { useRefEffect } from '@wordpress/compose';
import { useSelect, useDispatch } from '@wordpress/data';
import { store as blockEditorStore } from '@wordpress/block-editor';
import { unlock } from '../../lock-unlock';

const DISTANCE_THRESHOLD = 500;

function clamp( value: number, min: number, max: number ) {
	return Math.min( Math.max( value, min ), max );
}

function distanceFromRect( x: number, y: number, rect: DOMRect ) {
	const dx = x - clamp( x, rect.left, rect.right );
	const dy = y - clamp( y, rect.top, rect.bottom );
	return Math.sqrt( dx * dx + dy * dy );
}

export default function useSelectNearestEditableBlock( {
	isEnabled = true,
}: {
	isEnabled?: boolean;
} = {} ) {
	const { getEnabledClientIdsTree, getBlockName, getBlockOrder } = unlock(
		useSelect( blockEditorStore )
	);
	const { selectBlock } = useDispatch( blockEditorStore );

	return useRefEffect< HTMLElement >(
		( element ) => {
			if ( ! isEnabled ) {
				return;
			}

			const selectNearestEditableBlock = ( x: number, y: number ) => {
				const editableBlockClientIds =
					getEnabledClientIdsTree().flatMap(
						( { clientId }: { clientId: string } ) => {
							const blockName = getBlockName( clientId );
							if ( blockName === 'core/template-part' ) {
								return [];
							}
							if ( blockName === 'core/post-content' ) {
								const innerBlocks = getBlockOrder( clientId );
								if ( innerBlocks.length ) {
									return innerBlocks;
								}
							}
							return [ clientId ];
						}
					);

				let nearestDistance = Infinity,
					nearestClientId = null;

				for ( const clientId of editableBlockClientIds ) {
					const block = element.querySelector(
						`[data-block="${ clientId }"]`
					);
					if ( ! block ) {
						continue;
					}
					const rect = block.getBoundingClientRect();
					const distance = distanceFromRect( x, y, rect );
					if (
						distance < nearestDistance &&
						distance < DISTANCE_THRESHOLD
					) {
						nearestDistance = distance;
						nearestClientId = clientId;
					}
				}

				if ( nearestClientId ) {
					selectBlock( nearestClientId );
				}
			};

			const handleClick = ( event: MouseEvent ) => {
				const shouldSelect =
					event.target === element ||
					( event.target as HTMLElement ).classList.contains(
						'is-root-container'
					);
				if ( shouldSelect ) {
					selectNearestEditableBlock( event.clientX, event.clientY );
				}
			};

			element.addEventListener( 'click', handleClick );
			return () => element.removeEventListener( 'click', handleClick );
		},
		[ isEnabled ]
	);
}
