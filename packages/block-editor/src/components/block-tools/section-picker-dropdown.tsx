/**
 * The inline section picker in a dropdown, opened by a button between
 * sections, whether or not the editor is zoomed out.
 *
 * Behind the "Inline section picker" experiment.
 */
import type { ReactNode } from 'react';
import { Dropdown } from '@wordpress/components';
import { useDispatch, useSelect } from '@wordpress/data';
import ZoomOutModeSectionPicker from './zoom-out-mode-section-picker';
import { store as blockEditorStore } from '../../store';
import { unlock } from '../../lock-unlock';

const POPOVER_PROPS = {
	className: 'block-editor-zoom-out-section-picker__popover',
	placement: 'bottom',
	offset: 12,
	shift: true,
} as const;

export interface SectionPickerDropdownProps {
	/** The section root, where the section goes. */
	rootClientId: string | null | undefined;
	/** Index among the section root's blocks. */
	insertionIndex: number;
	/** Renders the button that opens the picker. */
	renderToggle: ( props: {
		isOpen: boolean;
		onToggle: () => void;
	} ) => ReactNode;
}

/**
 * Opens the patterns tab of the inserter sidebar at a place.
 *
 * @param rootClientId   The section root.
 * @param insertionIndex Index among the section root's blocks.
 * @return Opens it.
 */
export function useOpenPatternsInserter(
	rootClientId: string | null | undefined,
	insertionIndex: number
) {
	const setInserterIsOpened = useSelect(
		( select ) =>
			select( blockEditorStore ).getSettings()
				.__experimentalSetIsInserterOpened,
		[]
	);
	const { showInsertionPoint } = unlock( useDispatch( blockEditorStore ) );

	return () => {
		setInserterIsOpened?.( {
			rootClientId,
			insertionIndex,
			tab: 'patterns',
			category: 'all',
		} );
		showInsertionPoint( rootClientId, insertionIndex, {
			operation: 'insert',
		} );
	};
}

export default function SectionPickerDropdown( {
	rootClientId,
	insertionIndex,
	renderToggle,
}: SectionPickerDropdownProps ) {
	const openPatternsInserter = useOpenPatternsInserter(
		rootClientId,
		insertionIndex
	);

	return (
		<Dropdown
			focusOnMount="firstElement"
			popoverProps={ POPOVER_PROPS }
			renderToggle={ renderToggle }
			renderContent={ ( { onClose } ) => (
				<ZoomOutModeSectionPicker
					insertionIndex={ insertionIndex }
					onClose={ onClose }
					onViewAll={ () => {
						onClose();
						openPatternsInserter();
					} }
					rootClientId={ rootClientId }
				/>
			) }
		/>
	);
}
