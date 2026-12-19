import { __, _n, sprintf } from '@wordpress/i18n';
import { getBlockType } from '@wordpress/blocks';
import { privateApis as blockEditorPrivateApis } from '@wordpress/block-editor';
import {
	store as coreStore,
	privateApis as coreDataPrivateApis,
} from '@wordpress/core-data';
import { useSelect } from '@wordpress/data';
import { useMemo } from '@wordpress/element';
import { unlock } from '../../lock-unlock';
import { store as editorStore } from '../../store';

const { BlockRemovalWarningModal } = unlock( blockEditorPrivateApis );
const { getTemplateInfo } = unlock( coreDataPrivateApis );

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
const getBlockRemovalRules = ( templateTitle?: string ) => [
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

			// Other template blocks (post-template, query).
			const removedTemplateBlocks = removedBlocks.filter( ( { name } ) =>
				TEMPLATE_BLOCKS.includes( name )
			);
			if ( removedTemplateBlocks.length ) {
				const removedTemplateBlockTitles = [
					...new Set(
						removedTemplateBlocks.map(
							( { name } ) => getBlockType( name )?.title ?? name
						)
					),
				];
				const blockTitles = removedTemplateBlockTitles.join( ', ' );

				if ( templateTitle ) {
					return sprintf(
						/* translators: 1: Block title or comma separated list of block titles, 2: Template title. */
						_n(
							'Deleting the "%1$s" block will stop your post or page content from displaying on the "%2$s" template. It is not recommended.',
							'Deleting these blocks (%1$s) will stop your post or page content from displaying on the "%2$s" template. It is not recommended.',
							removedTemplateBlocks.length
						),
						blockTitles,
						templateTitle
					);
				}

				return sprintf(
					/* translators: %s: Block title or comma separated list of block titles. */
					_n(
						'Deleting the "%s" block will stop your post or page content from displaying on this template. It is not recommended.',
						'Deleting these blocks (%s) will stop your post or page content from displaying on this template. It is not recommended.',
						removedTemplateBlocks.length
					),
					blockTitles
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
	const { currentPostType, templateTitle } = useSelect( ( select ) => {
		const { getCurrentPostType, getCurrentPostId } = select( editorStore );
		const postType = getCurrentPostType();
		const postId = getCurrentPostId();

		let title: string | undefined;
		if ( postId && postType === 'wp_template' ) {
			const template = select( coreStore ).getEditedEntityRecord(
				'postType',
				postType,
				postId
			);
			const { default_template_types: templateTypes = [] } =
				select( coreStore ).getCurrentTheme() ?? {};
			title = template
				? getTemplateInfo( { template, templateTypes } )?.title
				: undefined;
		}

		return {
			currentPostType: postType,
			templateTitle: title,
		};
	}, [] );

	const removalRulesForPostType = useMemo(
		() =>
			getBlockRemovalRules( templateTitle ).filter( ( rule ) =>
				rule.postTypes.includes( currentPostType! )
			),
		[ currentPostType, templateTitle ]
	);

	if ( ! removalRulesForPostType ) {
		return null;
	}

	return <BlockRemovalWarningModal rules={ removalRulesForPostType } />;
}
