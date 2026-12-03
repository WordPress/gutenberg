import { __ } from '@wordpress/i18n';
import { privateApis as blockEditorPrivateApis } from '@wordpress/block-editor';
import { useSelect } from '@wordpress/data';
import { useMemo } from '@wordpress/element';
import { unlock } from '../../lock-unlock';
import { store as editorStore } from '../../store';

const { BlockRemovalWarningModal } = unlock( blockEditorPrivateApis );

interface RemovalBlock {
	name: string;
	attributes?: {
		metadata?: {
			bindings?: Record< string, { source?: string } >;
		};
	};
}

// Prevent accidental removal of certain blocks, asking the user for confirmation first.
const TEMPLATE_BLOCKS = [
	'core/post-content',
	'core/post-template',
	'core/query',
];
const BLOCK_REMOVAL_RULES = [
	{
		// Template blocks.
		// The warning is only shown when a user manipulates templates or template parts.
		postTypes: [ 'wp_template', 'wp_template_part' ],
		callback( removedBlocks: RemovalBlock[] ) {
			// Check specifically for post-content block first.
			const removedPostContentBlocks = removedBlocks.filter(
				( { name } ) => name === 'core/post-content'
			);
			if ( removedPostContentBlocks.length ) {
				return {
					description: __(
						'This block displays the content of posts and pages using this template.'
					),
					warning: __(
						'If you delete it, posts or pages using this template will not display any content.'
					),
					subtext: __( 'Visitors will see blank pages.' ),
					requireConfirmation: true,
				};
			}

			// Other template blocks (post-template, query) - keep existing string message.
			const removedTemplateBlocks = removedBlocks.filter( ( { name } ) =>
				TEMPLATE_BLOCKS.includes( name )
			);
			if ( removedTemplateBlocks.length ) {
				return removedBlocks.length === 1
					? __(
							'Deleting this block will stop your post or page content from displaying on this template. It is not recommended.'
						)
					: __(
							'Some of the deleted blocks will stop your post or page content from displaying on this template. It is not recommended.'
						);
			}
			return undefined;
		},
	},
	{
		// Pattern overrides.
		// The warning is only shown when the user edits a pattern.
		postTypes: [ 'wp_block' ],
		callback( removedBlocks: RemovalBlock[] ) {
			const removedBlocksWithOverrides = removedBlocks.filter(
				( { attributes } ) =>
					attributes?.metadata?.bindings &&
					Object.values( attributes.metadata.bindings ).some(
						( binding ) =>
							binding.source === 'core/pattern-overrides'
					)
			);
			if ( removedBlocksWithOverrides.length ) {
				return removedBlocks.length === 1
					? __(
							'The deleted block allows instance overrides. Removing it may result in content not displaying where this pattern is used. Are you sure you want to proceed?'
						)
					: __(
							'Some of the deleted blocks allow instance overrides. Removing them may result in content not displaying where this pattern is used. Are you sure you want to proceed?'
						);
			}
			return undefined;
		},
	},
];

export default function BlockRemovalWarnings() {
	const currentPostType = useSelect(
		( select ) => select( editorStore ).getCurrentPostType(),
		[]
	);

	const removalRulesForPostType = useMemo(
		() =>
			BLOCK_REMOVAL_RULES.filter(
				( rule ) =>
					!! currentPostType &&
					rule.postTypes.includes( currentPostType )
			),
		[ currentPostType ]
	);

	if ( ! removalRulesForPostType ) {
		return null;
	}

	return <BlockRemovalWarningModal rules={ removalRulesForPostType } />;
}
