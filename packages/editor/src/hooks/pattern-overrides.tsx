import { addFilter } from '@wordpress/hooks';
import { privateApis as patternsPrivateApis } from '@wordpress/patterns';
import { createHigherOrderComponent } from '@wordpress/compose';
import {
	store as blockEditorStore,
	useBlockEditingMode,
} from '@wordpress/block-editor';
import { useSelect } from '@wordpress/data';
import { getBlockBindingsSource } from '@wordpress/blocks';
import { store as editorStore } from '../store';
import { unlock } from '../lock-unlock';
import type { BlockEditComponent, HookBlockEditProps } from './types';

const {
	PatternOverridesControls,
	ResetOverridesControl,
	PATTERN_TYPES,
	PATTERN_SYNC_TYPES,
} = unlock( patternsPrivateApis );

/**
 * Override the default edit UI to include a new block inspector control for
 * assigning a partial syncing controls to supported blocks in the pattern editor.
 *
 * @param BlockEdit Original component.
 *
 * @return Wrapped component.
 */
const withPatternOverrideControls = createHigherOrderComponent(
	( BlockEdit: BlockEditComponent ) => ( props: HookBlockEditProps ) => (
		<>
			<BlockEdit key="edit" { ...props } />
			{ props.isSelected && (
				<ControlsWithStoreSubscription { ...props } />
			) }
		</>
	),
	'withPatternOverrideControls'
);

// Split into a separate component to avoid a store subscription
// on every block.
function ControlsWithStoreSubscription( props: HookBlockEditProps ) {
	const blockEditingMode = useBlockEditingMode();
	const {
		isSupportedBlock,
		hasPatternOverridesSource,
		isEditingSyncedPattern,
	} = useSelect(
		( select ) => {
			const { getCurrentPostType, getEditedPostAttribute } =
				select( editorStore );
			const { __experimentalBlockBindingsSupportedAttributes } =
				select( blockEditorStore ).getSettings();

			return {
				isSupportedBlock: !! (
					__experimentalBlockBindingsSupportedAttributes as
						Record< string, unknown > | undefined
				 )?.[ props.name ],
				// For editing link to the site editor if the theme and user permissions support it.
				hasPatternOverridesSource: !! getBlockBindingsSource(
					'core/pattern-overrides'
				),
				isEditingSyncedPattern:
					getCurrentPostType() === PATTERN_TYPES.user &&
					(
						getEditedPostAttribute( 'meta' ) as
							{ wp_pattern_sync_status?: string } | undefined
					 )?.wp_pattern_sync_status !==
						PATTERN_SYNC_TYPES.unsynced &&
					getEditedPostAttribute( 'wp_pattern_sync_status' ) !==
						PATTERN_SYNC_TYPES.unsynced,
			};
		},
		[ props.name ]
	);

	const metadata = props.attributes.metadata as
		| {
				name?: string;
				bindings?: Record< string, { source?: string } >;
		  }
		| undefined;
	const bindings = metadata?.bindings;
	const hasPatternBindings =
		!! bindings &&
		Object.values( bindings ).some(
			( binding ) => binding.source === 'core/pattern-overrides'
		);

	const shouldShowPatternOverridesControls =
		isEditingSyncedPattern && blockEditingMode === 'default';
	const shouldShowResetOverridesControl =
		! isEditingSyncedPattern &&
		!! metadata?.name &&
		blockEditingMode !== 'disabled' &&
		hasPatternBindings;

	if ( ! isSupportedBlock || ! hasPatternOverridesSource ) {
		return null;
	}

	return (
		<>
			{ shouldShowPatternOverridesControls && (
				<PatternOverridesControls { ...props } />
			) }
			{ shouldShowResetOverridesControl && (
				<ResetOverridesControl { ...props } />
			) }
		</>
	);
}

addFilter(
	'editor.BlockEdit',
	'core/editor/with-pattern-override-controls',
	withPatternOverrideControls
);
