import { useSelect, useDispatch } from '@wordpress/data';
import { useEffect, useState } from '@wordpress/element';
import BlockPopoverInbetween from '../block-popover/inbetween';
import ZoomOutModeInserterButton from './zoom-out-mode-inserter-button';
import InlineSectionPicker from './inline-section-picker';
import { store as blockEditorStore } from '../../store';
import { unlock } from '../../lock-unlock';
import type { ContentRef } from './types';

function ZoomOutModeInserters( {
	__unstableContentRef,
}: {
	__unstableContentRef?: ContentRef;
} ) {
	const [ isReady, setIsReady ] = useState( false );
	const hasSectionPicker = !! window.__experimentalInlineSectionPicker;
	// Where the inline section picker is open, if it is.
	const [ pickerIndex, setPickerIndex ] = useState< number | null >( null );
	const {
		hasSelection,
		blockOrder,
		setInserterIsOpened,
		sectionRootClientId,
		selectedBlockClientId,
		blockInsertionPoint,
		insertionPointVisible,
	} = useSelect( ( select ) => {
		const {
			getSettings,
			getBlockOrder,
			getSelectionStart,
			getSelectedBlockClientId,
			getSectionRootClientId,
			getBlockInsertionPoint,
			isBlockInsertionPointVisible,
		} = unlock( select( blockEditorStore ) );

		const root = getSectionRootClientId();

		return {
			hasSelection: !! getSelectionStart().clientId,
			blockOrder: getBlockOrder( root ),
			sectionRootClientId: root,
			setInserterIsOpened:
				getSettings().__experimentalSetIsInserterOpened,
			selectedBlockClientId: getSelectedBlockClientId(),
			blockInsertionPoint: getBlockInsertionPoint(),
			insertionPointVisible: isBlockInsertionPointVisible(),
		};
	}, [] );

	// eslint-disable-next-line @wordpress/no-unused-vars-before-return
	const { showInsertionPoint } = unlock( useDispatch( blockEditorStore ) );

	// Defer the initial rendering to avoid the jumps due to the animation.
	useEffect( () => {
		const timeout = setTimeout( () => {
			setIsReady( true );
		}, 500 );
		return () => {
			clearTimeout( timeout );
		};
	}, [] );

	if ( ! isReady || ! hasSelection ) {
		return null;
	}

	const previousClientId = selectedBlockClientId;
	const index = blockOrder.findIndex(
		( clientId: string ) => selectedBlockClientId === clientId
	);

	const insertionIndex = index + 1;

	const nextClientId = blockOrder[ insertionIndex ];

	// If the block insertion point is visible, and the insertion
	// Indices match then we don't need to render the inserter.
	if (
		insertionPointVisible &&
		blockInsertionPoint?.index === insertionIndex
	) {
		return null;
	}

	const openInserterSidebar = () => {
		setInserterIsOpened( {
			rootClientId: sectionRootClientId,
			insertionIndex,
			tab: 'patterns',
			category: 'all',
		} );
		showInsertionPoint( sectionRootClientId, insertionIndex, {
			operation: 'insert',
		} );
	};

	if ( hasSectionPicker && pickerIndex === insertionIndex ) {
		return (
			<InlineSectionPicker
				contentRef={ __unstableContentRef }
				insertionIndex={ insertionIndex }
				nextClientId={ nextClientId }
				onClose={ () => setPickerIndex( null ) }
				onViewAll={ () => {
					setPickerIndex( null );
					openInserterSidebar();
				} }
				previousClientId={ previousClientId }
				rootClientId={ sectionRootClientId }
			/>
		);
	}

	return (
		<BlockPopoverInbetween
			previousClientId={ previousClientId }
			nextClientId={ nextClientId }
		>
			<ZoomOutModeInserterButton
				onClick={ () => {
					if ( hasSectionPicker ) {
						setPickerIndex( insertionIndex );
						return;
					}
					openInserterSidebar();
				} }
			/>
		</BlockPopoverInbetween>
	);
}

export default ZoomOutModeInserters;
