import { lazy, Suspense } from '@wordpress/element';
import type { Pattern, ActionScriptParts } from '../../shared/types';

// Reads `wp.patterns` when it loads, so it is loaded only once the modal opens.
const DuplicatePatternModal = lazy( () => import( './modal' ) );

const duplicatePattern: ActionScriptParts< Pattern > = {
	isEligible: ( item ) => item.type !== 'wp_template_part',
	RenderModal: ( props ) => (
		<Suspense fallback={ null }>
			<DuplicatePatternModal { ...props } />
		</Suspense>
	),
};

/**
 * The JavaScript parts of the duplicate action for Pattern; its data is in
 * `action.php`.
 */
export default duplicatePattern;
