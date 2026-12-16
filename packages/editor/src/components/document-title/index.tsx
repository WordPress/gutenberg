import clsx from 'clsx';
import { __ } from '@wordpress/i18n';
import { useSelect } from '@wordpress/data';
import type { IconType } from '@wordpress/components';
import { BlockIcon } from '@wordpress/block-editor';
import { layout, symbol, symbolFilled } from '@wordpress/icons';
import {
	store as coreStore,
	privateApis as coreDataPrivateApis,
} from '@wordpress/core-data';
import { __unstableStripHTML as stripHTML } from '@wordpress/dom';
import { Text } from '@wordpress/ui';
import { TEMPLATE_POST_TYPES } from '../../store/constants';
import { store as editorStore } from '../../store';
import { getStylesCanvasTitle } from '../styles-canvas';
import { unlock } from '../../lock-unlock';
import useEditedSectionDetails from '../document-bar/useEditedSectionDetails';

const { getTemplateInfo } = unlock( coreDataPrivateApis );

/**
 * Says what is being edited, in the middle of the slim header beside a host's
 * rail: an icon for the kind of document, and its title.
 *
 * The icon is that of the document's post type, the layout icon for a
 * template, and the synced icon for a template part or a synced pattern.
 */
export default function DocumentTitle() {
	// Get details about the currently edited content-only section
	const unlockedPatternInfo = useEditedSectionDetails();

	const {
		postType,
		postTypeIcon,
		documentTitle,
		isNotFound,
		templateTitle,
		stylesCanvasTitle,
	} = useSelect( ( select ) => {
		const { getCurrentPostType, getCurrentPostId } = select( editorStore );

		const {
			getEditedEntityRecord,
			getCurrentTheme,
			isResolving: isResolvingSelector,
		} = select( coreStore );
		const _postType = getCurrentPostType();
		const _postId = getCurrentPostId();
		const _document = getEditedEntityRecord(
			'postType',
			_postType!,
			_postId!
		) as { title?: string };

		const { default_template_types: templateTypes = [] } =
			getCurrentTheme() ?? {};

		const _templateInfo = getTemplateInfo( {
			templateTypes,
			template: _document,
		} );

		// Check if styles canvas is active and get its title
		const { getStylesPath, getShowStylebook, getPostIcon } = unlock(
			select( editorStore )
		);
		const _stylesPath = getStylesPath();
		const _showStylebook = getShowStylebook();
		const _stylesCanvasTitle = getStylesCanvasTitle(
			_stylesPath,
			_showStylebook
		);

		return {
			postType: _postType,
			postTypeIcon: _postType ? getPostIcon( _postType, {} ) : undefined,
			documentTitle: _document.title,
			isNotFound:
				! _document &&
				! isResolvingSelector( 'getEditedEntityRecord', [
					'postType',
					_postType,
					_postId,
				] ),
			templateTitle: _templateInfo.title,
			stylesCanvasTitle: _stylesCanvasTitle,
		};
	}, [] );

	const isTemplate = TEMPLATE_POST_TYPES.includes( postType! );
	const entityTitle = isTemplate ? templateTitle : documentTitle;
	const isGlobal =
		[ 'template-part', 'synced-pattern' ].includes(
			unlockedPatternInfo?.type ?? ''
		) || [ 'wp_template_part', 'wp_block' ].includes( postType ?? '' );

	// Use pattern info if a pattern block is unlocked, otherwise use document/entity info
	const title =
		unlockedPatternInfo?.patternTitle || stylesCanvasTitle || entityTitle;

	let icon: IconType | undefined;
	if ( ! stylesCanvasTitle ) {
		if ( unlockedPatternInfo ) {
			// Only a global element has an icon: an unsynced pattern is part
			// of the page, and edits inline.
			if ( unlockedPatternInfo.type === 'template-part' ) {
				icon = symbolFilled;
			} else if ( unlockedPatternInfo.type === 'synced-pattern' ) {
				icon = symbol;
			}
		} else if ( postType === 'wp_template_part' ) {
			icon = symbolFilled;
		} else if ( postType === 'wp_block' ) {
			icon = symbol;
		} else if ( isTemplate ) {
			icon = layout;
		} else {
			// A page is a page, whether or not its template shows around it.
			icon = postTypeIcon;
		}
	}

	return (
		<div
			className={ clsx( 'editor-document-title', {
				'is-global': isGlobal,
			} ) }
		>
			{ isNotFound ? (
				<Text>{ __( 'Document not found' ) }</Text>
			) : (
				<div className="editor-document-title__content">
					{ icon && (
						<BlockIcon
							className="editor-document-title__icon"
							icon={ icon }
						/>
					) }
					<Text variant="body-md" render={ <h1 /> }>
						<span className="editor-document-title__text">
							{ title ? stripHTML( title ) : __( 'No title' ) }
						</span>
					</Text>
				</div>
			) }
		</div>
	);
}
