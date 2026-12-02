import { useSelect, useDispatch } from '@wordpress/data';
import { Dropdown } from '@wordpress/components';
import { useEffect, useState } from '@wordpress/element';
import BlockPopoverInbetween from '../block-popover/inbetween';
import ZoomOutModeInserterButton from './zoom-out-mode-inserter-button';
import ZoomOutModeSectionPicker from './zoom-out-mode-section-picker';
import { store as blockEditorStore } from '../../store';
import { unlock } from '../../lock-unlock';

const SECTION_PICKER_POPOVER_PROPS = {
	className: 'block-editor-zoom-out-section-picker__popover',
	placement: 'bottom',
	offset: 12,
	shift: true,
} as const;

function ZoomOutModeInserters() {
	const [ isReady, setIsReady ] = useState( false );
	const hasSectionPicker = !! window.__experimentalInlineSectionPicker;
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

	return (
		<BlockPopoverInbetween
			previousClientId={ previousClientId }
			nextClientId={ nextClientId }
		>
			{ hasSectionPicker ? (
				<Dropdown
					// A new place for the section starts closed.
					key={ insertionIndex }
					focusOnMount="firstElement"
					popoverProps={ SECTION_PICKER_POPOVER_PROPS }
					renderToggle={ ( { isOpen, onToggle } ) => (
						<ZoomOutModeInserterButton
							isPressed={ isOpen }
							onClick={ onToggle }
						/>
					) }
					renderContent={ ( { onClose } ) => (
						<ZoomOutModeSectionPicker
							insertionIndex={ insertionIndex }
							onClose={ onClose }
							onViewAll={ () => {
								onClose();
								openInserterSidebar();
							} }
							rootClientId={ sectionRootClientId }
						/>
					) }
				/>
			) : (
				<ZoomOutModeInserterButton onClick={ openInserterSidebar } />
			) }
		</BlockPopoverInbetween>
	);
}

export default ZoomOutModeInserters;
