import type { Ref } from 'react';
import { Button as WCButton, Icon as WCIcon } from '@wordpress/components';
import {
	store as coreStore,
	privateApis as coreDataPrivateApis,
} from '@wordpress/core-data';
import { useSelect } from '@wordpress/data';
import { __unstableStripHTML as stripHTML } from '@wordpress/dom';
import { decodeEntities } from '@wordpress/html-entities';
import { __, isRTL, sprintf } from '@wordpress/i18n';
import { chevronDown, chevronLeft, chevronRight, grid } from '@wordpress/icons';
import { Text } from '@wordpress/ui';
import { store as editorStore } from '../../store';
import {
	NAVIGATION_POST_TYPE,
	PATTERN_POST_TYPE,
	TEMPLATE_POST_TYPE,
	TEMPLATE_PART_POST_TYPE,
} from '../../store/constants';
import { unlock } from '../../lock-unlock';
import PostActions from '../post-actions';
import PreviewDropdown from '../preview-dropdown';
import type { RailProps } from './rail';

const { getTemplateInfo } = unlock( coreDataPrivateApis );

/**
 * Names the button that goes back to editing after the type of document it
 * edits, so it says what a press does to what is previewed.
 *
 * A post type's own label is written as a title, so the types the editor
 * knows are spelled out here as the rest of its buttons are. Other types
 * say it their own way.
 *
 * @param postType      The type of the document.
 * @param editItemLabel The post type's own label for editing one of its items.
 * @return The button's label.
 */
function getEditLabel( postType: string | null, editItemLabel?: string ) {
	switch ( postType ) {
		case 'page':
			return __( 'Edit page' );
		case 'post':
			return __( 'Edit post' );
		case TEMPLATE_POST_TYPE:
			return __( 'Edit template' );
		case TEMPLATE_PART_POST_TYPE:
			return __( 'Edit template part' );
		case PATTERN_POST_TYPE:
			return __( 'Edit pattern' );
		case NAVIGATION_POST_TYPE:
			return __( 'Edit navigation' );
		default:
			return editItemLabel
				? decodeEntities( editItemLabel )
				: __( 'Edit' );
	}
}

/**
 * The editor's header while one of the host's sections is open beside it.
 * The document is only previewed then, so the header holds what a preview
 * needs: the way back to editing, the ways to the documents previewed before
 * and after this one, which document this is with its actions,
 * the size it is previewed at, and the way out to all of the documents.
 *
 * While all of the documents are previewed, none of them is the one the
 * header is about, so it only says so, and keeps the way back.
 *
 * @param props                       Component props.
 * @param props.onEdit                Goes back to editing the document.
 * @param props.previewHistory        Goes back and ahead between the documents that were previewed. Without it, there are no buttons for it.
 * @param props.onToggleAllDocuments  Zooms out to all of the site's documents, and back. Without it, there is no button for it.
 * @param props.isShowingAllDocuments Whether all of the documents are previewed.
 * @param props.allDocumentsButtonRef The button that zooms out, which takes focus back once a document is chosen.
 * @param props.onActionPerformed     Called when one of the document's actions is performed.
 */
export default function BrowseHeader( {
	onEdit,
	previewHistory,
	onToggleAllDocuments,
	isShowingAllDocuments = false,
	allDocumentsButtonRef,
	onActionPerformed,
}: {
	onEdit: () => void;
	previewHistory?: RailProps[ 'previewHistory' ];
	onToggleAllDocuments?: () => void;
	isShowingAllDocuments?: boolean;
	allDocumentsButtonRef?: Ref< HTMLButtonElement >;
	onActionPerformed?: ( actionId: string, items: any[] ) => void;
} ) {
	const { postType, postId, title, icon, postTypeLabel, editItemLabel } =
		useSelect( ( select ) => {
			const { getCurrentPostType, getCurrentPostId, getPostTypeLabel } =
				select( editorStore );
			const { getPostIcon } = unlock( select( editorStore ) );
			const { getEditedEntityRecord, getCurrentTheme, getPostType } =
				select( coreStore );
			const _postType = getCurrentPostType();
			const _postId = getCurrentPostId();
			// Which fields a record has depends on its post type.
			const record: Record< string, any > | undefined =
				( _postType &&
					_postId &&
					getEditedEntityRecord( 'postType', _postType, _postId ) ) ||
				undefined;
			const { default_template_types: templateTypes = [] } =
				getCurrentTheme() ?? {};
			const templateInfo =
				record &&
				( _postType === TEMPLATE_POST_TYPE ||
					_postType === TEMPLATE_PART_POST_TYPE )
					? getTemplateInfo( { template: record, templateTypes } )
					: undefined;

			return {
				postType: _postType,
				postId: _postId,
				title: templateInfo?.title || record?.title,
				icon: getPostIcon( _postType, { area: record?.area } ),
				postTypeLabel: getPostTypeLabel(),
				editItemLabel: _postType
					? getPostType( _postType )?.labels?.edit_item
					: undefined,
			};
		}, [] );

	const documentTitle =
		typeof title === 'string' && title
			? decodeEntities( stripHTML( title ) )
			: __( 'No title' );

	return (
		<div className="editor-browse-header">
			<div className="editor-browse-header__start">
				{ ! isShowingAllDocuments && (
					<WCButton
						variant="secondary"
						size="compact"
						onClick={ onEdit }
					>
						{ getEditLabel( postType, editItemLabel ) }
					</WCButton>
				) }
				{ ! isShowingAllDocuments && previewHistory && (
					<>
						<WCButton
							size="compact"
							icon={ isRTL() ? chevronRight : chevronLeft }
							label={ __( 'Previous document' ) }
							disabled={ ! previewHistory.onPrevious }
							accessibleWhenDisabled
							onClick={ previewHistory.onPrevious }
						/>
						<WCButton
							size="compact"
							icon={ isRTL() ? chevronLeft : chevronRight }
							label={ __( 'Next document' ) }
							disabled={ ! previewHistory.onNext }
							accessibleWhenDisabled
							onClick={ previewHistory.onNext }
						/>
					</>
				) }
			</div>
			<div className="editor-browse-header__center">
				{ isShowingAllDocuments && (
					<Text
						className="editor-browse-header__heading"
						render={ <h1 /> }
					>
						{ __( 'All documents' ) }
					</Text>
				) }
				{ ! isShowingAllDocuments && postType && postId && (
					<PostActions
						postType={ postType }
						postId={ postId }
						onActionPerformed={ onActionPerformed }
						toggle={
							<WCButton
								size="compact"
								className="editor-browse-header__document"
								accessibleWhenDisabled
								aria-label={
									postTypeLabel
										? sprintf(
												/* translators: 1: Type of document, such as Page. 2: The document's title. */
												__( '%1$s: %2$s' ),
												decodeEntities( postTypeLabel ),
												documentTitle
											)
										: documentTitle
								}
							>
								<WCIcon icon={ icon } />
								<span className="editor-browse-header__title">
									{ documentTitle }
								</span>
								<WCIcon
									className="editor-browse-header__chevron"
									icon={ chevronDown }
								/>
							</WCButton>
						}
					/>
				) }
			</div>
			<div className="editor-browse-header__end">
				{ ! isShowingAllDocuments && (
					<PreviewDropdown forceIsAutosaveable={ false } />
				) }
				{ onToggleAllDocuments && (
					<WCButton
						ref={ allDocumentsButtonRef }
						size="compact"
						icon={ grid }
						label={ __( 'All documents' ) }
						isPressed={ isShowingAllDocuments }
						onClick={ onToggleAllDocuments }
					/>
				) }
			</div>
		</div>
	);
}
