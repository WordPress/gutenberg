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
				const isOpen =
					typeof updater === 'function'
						? updater(
								selectStore(
									customizeWidgetsStore
								).isInserterOpened()
							)
						: updater;

				setIsInserterOpened( isOpen );
			},
			[ setIsInserterOpened ]
		),
	] as const;
}
