import { useDispatch, useSelect } from '@wordpress/data';
import { store as blockEditorStore } from '../../store';
import { unlock } from '../../lock-unlock';

/**
 * Returns a function that opens the patterns tab of the inserter sidebar at
 * a place, showing the insertion point there.
 *
 * @return Opens it, given the root and the index among its blocks.
 */
export function useOpenPatternsInserter() {
	const setInserterIsOpened = useSelect(
		( select ) =>
			select( blockEditorStore ).getSettings()
				.__experimentalSetIsInserterOpened,
		[]
	);
	const { showInsertionPoint } = unlock( useDispatch( blockEditorStore ) );

	return (
		rootClientId: string | null | undefined,
		insertionIndex: number
	) => {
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
