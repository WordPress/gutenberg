import { useSelect } from '@wordpress/data';
import MetaBoxesArea from './meta-boxes-area';
import MetaBoxVisibility from './meta-box-visibility';
import { store as editPostStore } from '../../store';
import type { MetaBoxesProps } from './types';

export default function MetaBoxes( { location }: MetaBoxesProps ) {
	const metaBoxes = useSelect(
		( select ) =>
			select( editPostStore ).getMetaBoxesPerLocation( location ),
		[ location ]
	);
	return (
		<>
			{ ( metaBoxes ?? [] ).map( ( { id } ) => (
				<MetaBoxVisibility key={ id } id={ id } />
			) ) }
			<MetaBoxesArea location={ location } />
		</>
	);
}
