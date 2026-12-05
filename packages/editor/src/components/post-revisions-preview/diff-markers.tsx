import {
	useState,
	useMemo,
	useRef,
	useCallback,
	useEffect,
} from '@wordpress/element';
import { useRefEffect, useMergeRefs } from '@wordpress/compose';
import { useSelect } from '@wordpress/data';
import {
	privateApis as blockEditorPrivateApis,
	store as blockEditorStore,
} from '@wordpress/block-editor';
import { __ } from '@wordpress/i18n';
import { Tooltip } from '@wordpress/ui';
import { unlock } from '../../lock-unlock';
import type { DiffBlock, RevisionDiffStatus } from './block-diff';

type DiffStatus = RevisionDiffStatus[ 'status' ];

interface DiffMarker {
	clientId: string;
	status: DiffStatus;
}

const { useBlockElementRef } = unlock( blockEditorPrivateApis );

/**
 * Recursively collect blocks with diff status.
 *
 * @param blocks The blocks to search.
 * @return Blocks with __revisionDiffStatus.
 */
function collectDiffBlocks( blocks: DiffBlock[] ): DiffMarker[] {
	const result: DiffMarker[] = [];
	for ( const block of blocks ) {
		if ( block.__revisionDiffStatus?.status ) {
			result.push( {
				clientId: block.clientId,
				status: block.__revisionDiffStatus.status,
			} );
		}
		if ( block.innerBlocks?.length ) {
			result.push( ...collectDiffBlocks( block.innerBlocks ) );
		}
	}
	return result;
}

const STATUS_LABELS = {
	added: __( 'Go to added block' ),
	removed: __( 'Go to removed block' ),
	modified: __( 'Go to modified block' ),
};

function calculatePosition( el: HTMLElement | null ) {
	if ( ! el ) {
		return null;
	}
	const doc = el.ownerDocument;
	const scrollHeight = doc.documentElement.scrollHeight;
	const rect = el.getBoundingClientRect();
	const scrollTop = doc.documentElement.scrollTop;
	const top = rect.top + scrollTop;
	return {
		top: ( top / scrollHeight ) * 100,
		height: ( rect.height / scrollHeight ) * 100,
	};
}

/**
 * Button component for a single diff marker.
 *
 * @param props           Component props.
 * @param props.clientId  The block client ID.
 * @param props.status    The diff status (added/removed/modified).
 * @param props.subscribe Function to subscribe to position updates.
 * @return The diff marker button or null if position not calculated.
 */
function DiffMarkerButton( {
	clientId,
	status,
	subscribe,
}: {
	clientId: string;
	status: DiffStatus;
	subscribe: ( cb: () => void ) => () => void;
} ) {
	const blockRef = useRef< HTMLElement >( null );
	useBlockElementRef( clientId, blockRef );
	const [ position, setPosition ] = useState( () =>
		calculatePosition( blockRef.current )
	);

	useEffect( () => {
		return subscribe( () => {
			setPosition( calculatePosition( blockRef.current ) );
		} );
	}, [ subscribe ] );

	useEffect( () => {
		setPosition( calculatePosition( blockRef.current ) );
	}, [ status ] );

	if ( ! position ) {
		return null;
	}

	return (
		<Tooltip.Root>
			<Tooltip.Trigger
				render={
					<button
						className={ `revision-diff-marker is-${ status }` }
						style={ {
							top: `${ position.top }%`,
							height: `${ Math.max( position.height, 0.5 ) }%`,
						} }
						onClick={ () => blockRef.current?.focus() }
						aria-label={ STATUS_LABELS[ status ] }
					/>
				}
			/>
			<Tooltip.Popup>{ STATUS_LABELS[ status ] }</Tooltip.Popup>
		</Tooltip.Root>
	);
}

/**
 * Hook that provides diff markers functionality.
 * Returns a ref callback for the content element and a DiffMarkers component.
 * Must be used inside a BlockEditorProvider context.
 *
 * @return Tuple of [contentRef, DiffMarkersComponent].
 */
export function useDiffMarkers() {
	const [ isMounted, setIsMounted ] = useState( false );
	const subscribersRef = useRef( new Set< () => void >() );
	const blocks = useSelect(
		( select ) => select( blockEditorStore ).getBlocks() as DiffBlock[],
		[]
	);
	const diffBlocks = useMemo( () => collectDiffBlocks( blocks ), [ blocks ] );
	const subscribe = useCallback( ( callback: () => void ) => {
		subscribersRef.current.add( callback );
		return () => subscribersRef.current.delete( callback );
	}, [] );
	const contentRef = useRefEffect< HTMLElement >( ( element ) => {
		const { ownerDocument } = element;
		const { defaultView } = ownerDocument;
		const resizeObserver = new defaultView!.ResizeObserver( () => {
			subscribersRef.current.forEach( ( cb ) => cb() );
		} );
		resizeObserver.observe( ownerDocument.body );
		return () => {
			resizeObserver.disconnect();
		};
	}, [] );
	return [
		useMergeRefs( [ contentRef, setIsMounted as unknown as () => void ] ),
		<div
			key="diff-markers"
			className="revision-diff-markers"
			role="navigation"
			aria-label={ __( 'Document changes' ) }
		>
			{ isMounted &&
				diffBlocks.map( ( { clientId, status } ) => (
					<DiffMarkerButton
						key={ clientId }
						clientId={ clientId }
						status={ status }
						subscribe={ subscribe }
					/>
				) ) }
		</div>,
	] as const;
}
