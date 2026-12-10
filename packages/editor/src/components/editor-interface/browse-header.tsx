import { Button, Icon as WCIcon } from '@wordpress/components';
import {
	store as coreStore,
	privateApis as coreDataPrivateApis,
} from '@wordpress/core-data';
import { useSelect } from '@wordpress/data';
import { __unstableStripHTML as stripHTML } from '@wordpress/dom';
import { decodeEntities } from '@wordpress/html-entities';
import { __, isRTL, sprintf } from '@wordpress/i18n';
import { chevronDown, chevronLeft, chevronRight } from '@wordpress/icons';
import { store as editorStore } from '../../store';
import {
	TEMPLATE_POST_TYPE,
	TEMPLATE_PART_POST_TYPE,
} from '../../store/constants';
import { unlock } from '../../lock-unlock';
import PostActions from '../post-actions';
import PreviewDropdown from '../preview-dropdown';

const { getTemplateInfo } = unlock( coreDataPrivateApis );

/**
 * The editor's header while one of the host's sections is open beside it.
 * The document is only previewed then, so the header holds what a preview
 * needs: the way back to editing, moving between the documents previewed,
 * which document this is with its actions, and the size it is previewed at.
 *
 * @param props                   Component props.
 * @param props.onEdit            Goes back to editing the document.
 * @param props.onBack            Goes to the document previewed before this one.
 * @param props.onForward         Goes to the document previewed after this one.
 * @param props.onActionPerformed Called when one of the document's actions is performed.
 */
export default function BrowseHeader( {
	onEdit,
	onBack,
	onForward,
	onActionPerformed,
}: {
	onEdit: () => void;
	onBack?: () => void;
	onForward?: () => void;
	onActionPerformed?: ( actionId: string, items: any[] ) => void;
} ) {
	const { postType, postId, title, icon, postTypeLabel } = useSelect(
		( select ) => {
			const { getCurrentPostType, getCurrentPostId, getPostTypeLabel } =
				select( editorStore );
			const { getPostIcon } = unlock( select( editorStore ) );
			const { getEditedEntityRecord, getCurrentTheme } =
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
			};
		},
		[]
	);

	const documentTitle =
		typeof title === 'string' && title
			? decodeEntities( stripHTML( title ) )
			: __( 'No title' );

	return (
		<div className="editor-browse-header">
			<div className="editor-browse-header__start">
				<Button variant="primary" size="compact" onClick={ onEdit }>
					{ __( 'Edit' ) }
				</Button>
				{ onBack && (
					<Button
						size="compact"
						icon={ isRTL() ? chevronRight : chevronLeft }
						label={ __( 'Back' ) }
						onClick={ onBack }
					/>
				) }
				{ onForward && (
					<Button
						size="compact"
						icon={ isRTL() ? chevronLeft : chevronRight }
						label={ __( 'Forward' ) }
						onClick={ onForward }
					/>
				) }
			</div>
			<div className="editor-browse-header__center">
				{ postType && postId && (
					<PostActions
						postType={ postType }
						postId={ postId }
						onActionPerformed={ onActionPerformed }
						toggle={
							<Button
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
							</Button>
						}
					/>
				) }
			</div>
			<div className="editor-browse-header__end">
				<PreviewDropdown forceIsAutosaveable={ false } />
			</div>
		</div>
	);
}
