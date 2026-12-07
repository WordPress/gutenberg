import { useEffect, useCallback } from '@wordpress/element';
import { useSelect, useDispatch, select as selectStore } from '@wordpress/data';
import { store as customizeWidgetsStore } from '../../store';
import type { InserterOuterSection } from '../../types';
import type { SetIsInserterOpened } from './types';

export default function useInserter( inserter: InserterOuterSection ) {
	const isInserterOpened = useSelect(
		( select ) => select( customizeWidgetsStore ).isInserterOpened(),
		[]
	);
	const { setIsInserterOpened } = useDispatch( customizeWidgetsStore );

	useEffect( () => {
		if ( isInserterOpened ) {
			inserter.open();
		} else {
			inserter.close();
		}
	}, [ inserter, isInserterOpened ] );

	return [
		isInserterOpened,
		useCallback(
			( updater: Parameters< SetIsInserterOpened >[ 0 ] ) => {
				let isOpen = updater;
				if ( typeof updater === 'function' ) {
					isOpen = updater(
						selectStore( customizeWidgetsStore ).isInserterOpened()
					);
				}

				setIsInserterOpened( isOpen as boolean );
			},
			[ setIsInserterOpened ]
		),
	] as const;
}
