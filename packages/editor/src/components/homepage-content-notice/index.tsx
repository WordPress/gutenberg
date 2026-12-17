import { parse, type Block } from '@wordpress/blocks';
import { store as coreStore } from '@wordpress/core-data';
import { useSelect } from '@wordpress/data';
import { useMemo } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { Notice } from '@wordpress/ui';
import { store as editorStore } from '../../store';
import { TEMPLATE_POST_TYPE } from '../../store/constants';
import { unlock } from '../../lock-unlock';

type NavigateToEntityRecord = ( args: {
	postId: string | number;
	postType: string;
} ) => void;

/**
 * Whether a list of blocks, or any of their inner blocks, includes a Post
 * Content block.
 *
 * @param blocks The blocks to search.
 * @return Whether a Post Content block was found.
 */
export function hasPostContentBlock( blocks: Block[] ): boolean {
	return blocks.some(
		( block ) =>
			block.name === 'core/post-content' ||
			hasPostContentBlock( block.innerBlocks ?? [] )
	);
}

/**
 * Warns when the page being edited is set as the homepage but its content
 * isn't shown there. The template hierarchy always uses the Front Page
 * template for the homepage when one exists, so if that template has no Post
 * Content block, the page's content never appears on the site.
 *
 * Post Content placed inside a template part isn't detected, so the notice
 * errs on the side of showing in that rare case.
 *
 * @return The rendered component.
 */
export default function HomepageContentNotice() {
	const { template, templateId, canEditTemplate, onNavigateToEntityRecord } =
		useSelect( ( select ) => {
			const {
				getCurrentPostId,
				getCurrentPostType,
				getCurrentTemplateId,
				getEditorSettings,
			} = select( editorStore );
			const { getEditedEntityRecord, canUser } = select( coreStore );
			const postId = getCurrentPostId();
			const homePage = unlock( select( coreStore ) ).getHomePage();
			const isHomepage =
				getCurrentPostType() === 'page' &&
				homePage?.postType === 'page' &&
				homePage?.postId === String( postId );
			const _templateId = getCurrentTemplateId();
			if ( ! isHomepage || ! _templateId ) {
				return {};
			}
			const _template = getEditedEntityRecord(
				'postType',
				TEMPLATE_POST_TYPE,
				_templateId
			) as
				| {
						slug?: string;
						content?: string | ( ( ...args: unknown[] ) => string );
						blocks?: Block[];
				  }
				| undefined;
			return {
				template:
					_template?.slug === 'front-page' ? _template : undefined,
				templateId: _templateId,
				canEditTemplate: !! canUser( 'create', {
					kind: 'postType',
					name: TEMPLATE_POST_TYPE,
				} ),
				onNavigateToEntityRecord: getEditorSettings()
					.onNavigateToEntityRecord as
					NavigateToEntityRecord | undefined,
			};
		}, [] );

	const isContentHidden = useMemo( () => {
		if ( ! template ) {
			return false;
		}
		if ( template.blocks ) {
			return ! hasPostContentBlock( template.blocks );
		}
		if ( typeof template.content !== 'string' ) {
			// The template hasn't loaded its content yet.
			return false;
		}
		return ! hasPostContentBlock( parse( template.content ) );
	}, [ template ] );

	if ( ! isContentHidden ) {
		return null;
	}

	const message = __(
		'This page is set as your homepage, but your Front Page template is shown there instead, so this content won’t appear on your site.'
	);

	return (
		<Notice.Root
			className="editor-homepage-content-notice"
			intent="warning"
			spokenMessage={ message }
		>
			<Notice.Description>{ message }</Notice.Description>
			{ canEditTemplate && onNavigateToEntityRecord && (
				<Notice.Actions>
					<Notice.ActionButton
						variant="outline"
						onClick={ () =>
							onNavigateToEntityRecord( {
								postId: templateId!,
								postType: TEMPLATE_POST_TYPE,
							} )
						}
					>
						{ __( 'Edit template' ) }
					</Notice.ActionButton>
				</Notice.Actions>
			) }
		</Notice.Root>
	);
}
