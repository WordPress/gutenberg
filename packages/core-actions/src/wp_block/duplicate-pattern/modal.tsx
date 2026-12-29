import { _x } from '@wordpress/i18n';
import { privateApis as patternsPrivateApis } from '@wordpress/patterns';
import type { RenderModalProps } from '@wordpress/dataviews';
import { unlock } from '../../lock-unlock';
import type { Pattern } from '../../shared/types';

const { CreatePatternModalContents, useDuplicatePatternProps } =
	unlock( patternsPrivateApis );

export default function DuplicatePatternModal( {
	items,
	closeModal,
}: RenderModalProps< Pattern > ) {
	const [ item ] = items;
	const duplicatedProps = useDuplicatePatternProps( {
		pattern: item,
		onSuccess: () => closeModal?.(),
	} );
	return (
		<CreatePatternModalContents
			onClose={ closeModal }
			confirmLabel={ _x( 'Duplicate', 'action label' ) }
			{ ...duplicatedProps }
		/>
	);
}
