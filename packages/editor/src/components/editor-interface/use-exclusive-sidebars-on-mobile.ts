import { useSelect, useDispatch } from '@wordpress/data';
import { usePrevious, useViewportMatch } from '@wordpress/compose';
import { useEffect } from '@wordpress/element';
import { store as interfaceStore } from '@wordpress/interface';
import { store as editorStore } from '../../store';

/**
 * On small viewports, the secondary sidebar (inserter or list view) and the
 * complementary area (settings or plugin sidebar) occupy the same space and
 * the latter covers the former. Keep them mutually exclusive there: whichever
 * opens last closes the other one.
 */
export default function useExclusiveSidebarsOnMobile() {
	const isMobileViewport = useViewportMatch( 'medium', '<' );
	const { isSecondarySidebarOpened, activeComplementaryArea } = useSelect(
		( select ) => ( {
			isSecondarySidebarOpened:
				!! select( editorStore ).isInserterOpened() ||
				select( editorStore ).isListViewOpened(),
			activeComplementaryArea:
				select( interfaceStore ).getActiveComplementaryArea( 'core' ),
		} ),
		[]
	);
	const previousActiveComplementaryArea = usePrevious(
		activeComplementaryArea
	);
	const { setIsInserterOpened, setIsListViewOpened } =
		useDispatch( editorStore );
	const { disableComplementaryArea } = useDispatch( interfaceStore );

	useEffect( () => {
		if (
			! isMobileViewport ||
			! isSecondarySidebarOpened ||
			! activeComplementaryArea
		) {
			return;
		}
		if ( activeComplementaryArea !== previousActiveComplementaryArea ) {
			// The complementary area was opened last.
			setIsInserterOpened( false );
			setIsListViewOpened( false );
		} else {
			// The secondary sidebar was opened last.
			disableComplementaryArea( 'core' );
		}
	}, [
		isMobileViewport,
		isSecondarySidebarOpened,
		activeComplementaryArea,
		previousActiveComplementaryArea,
		setIsInserterOpened,
		setIsListViewOpened,
		disableComplementaryArea,
	] );
}
