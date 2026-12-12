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
import type {
	BlockEditComponent,
	HookBlockEditProps,
	PatternOverridesControlsProps,
} from './types';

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
function ControlsWithStoreSubscription( props: PatternOverridesControlsProps ) {
	const blockEditingMode = useBlockEditingMode();
	const {
		isSupportedBlock,
		hasPatternOverridesSource,
		isEditingSyncedPattern,
		isInTemplatePart,
	} = useSelect(
		( select ) => {
			const { getCurrentPostType, getEditedPostAttribute } =
				select( editorStore );
			const { getSettings, getBlockParentsByBlockName } =
				select( blockEditorStore );
			const { __experimentalBlockBindingsSupportedAttributes } =
				getSettings();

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
				// A Group in a template part can have its inner blocks
				// overridden by each Template Part block that shows it.
				isInTemplatePart:
					props.name === 'core/group' &&
					( getCurrentPostType() === 'wp_template_part' ||
						getBlockParentsByBlockName(
							props.clientId,
							'core/template-part'
						).length > 0 ),
			};
		},
		[ props.name, props.clientId ]
	);

	const bindings = props.attributes.metadata?.bindings;
	const hasPatternBindings =
		!! bindings &&
		Object.values( bindings ).some(
			( binding ) => binding.source === 'core/pattern-overrides'
		);

	// The template part itself is edited when its blocks are editable.
	const isEditingSource =
		isEditingSyncedPattern ||
		( isInTemplatePart && blockEditingMode === 'default' );
	const shouldShowPatternOverridesControls =
		isEditingSource && blockEditingMode === 'default';
	const shouldShowResetOverridesControl =
		! isEditingSource &&
		!! props.attributes.metadata?.name &&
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
