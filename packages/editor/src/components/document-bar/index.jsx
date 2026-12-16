import clsx from 'clsx';
import { __ } from '@wordpress/i18n';
import { useSelect } from '@wordpress/data';
import { Button, __experimentalText as WCText } from '@wordpress/components';
import { BlockIcon } from '@wordpress/block-editor';
import { chevronDown, layout, symbol, symbolFilled } from '@wordpress/icons';
import {
	store as coreStore,
	privateApis as coreDataPrivateApis,
} from '@wordpress/core-data';
import { __unstableStripHTML as stripHTML } from '@wordpress/dom';
import { TEMPLATE_POST_TYPES } from '../../store/constants';
import { store as editorStore } from '../../store';
import { getStylesCanvasTitle } from '../styles-canvas';
import { unlock } from '../../lock-unlock';
import useEditedSectionDetails from './useEditedSectionDetails';
import PostActions from '../post-actions';

/** @typedef {import("@wordpress/components").IconType} IconType */

const { getTemplateInfo } = unlock( coreDataPrivateApis );

/**
 * This component renders a bar at the top of the editor that says what is being edited. It displays an icon for
 * the kind of document, its title, and a menu of the document's actions. It also handles different states of the
 * document, such as "not found" or "unsynced".
 *
 * @example
 * ```jsx
 * <DocumentBar />
 * ```
 *
 * @param {Object}                                         props                   The component props.
 * @param {string}                                         props.title             A title for the document, defaulting to the document or template title currently being edited.
 * @param {IconType}                                       props.icon              An icon for the document. Defaults to one that says what is being edited: the icon of the
 *                                                                                 document's post type, the layout icon for a template, and the synced icon for a
 *                                                                                 template part or synced pattern.
 * @param {( actionId: string, items: unknown[] ) => void} props.onActionPerformed Called after an action from the document's menu runs.
 * @param {boolean}                                        props.showActions       Whether the bar has the menu of the document's actions. Defaults to `true`.
 *
 * @return {React.ReactNode} The rendered DocumentBar component.
 */
export default function DocumentBar( props ) {
	// Get details about the currently edited content-only section
	const unlockedPatternInfo = useEditedSectionDetails();

	const {
		postId,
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
			_postType,
			_postId
		);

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
			postId: _postId,
			postType: _postType,
			postTypeIcon: _postType ? getPostIcon( _postType, {} ) : undefined,
			documentTitle: _document.title,
			isNotFound:
				! _document &&
				! isResolvingSelector(
					'getEditedEntityRecord',
					'postType',
					_postType,
					_postId
				),
			templateTitle: _templateInfo.title,
			stylesCanvasTitle: _stylesCanvasTitle,
		};
	}, [] );

	const isTemplate = TEMPLATE_POST_TYPES.includes( postType );
	const entityTitle = isTemplate ? templateTitle : documentTitle;
	const isGlobal =
		[ 'template-part', 'synced-pattern' ].includes(
			unlockedPatternInfo?.type
		) || [ 'wp_template_part', 'wp_block' ].includes( postType );

	// Use pattern info if a pattern block is unlocked, otherwise use document/entity info
	const title =
		unlockedPatternInfo?.patternTitle ||
		props.title ||
		stylesCanvasTitle ||
		entityTitle;

	let icon = props.icon;
	if ( ! icon && ! props.title && ! stylesCanvasTitle ) {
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

	// The document the menu acts on: the section being edited in place, if it
	// is saved to an entity of its own, or else the document itself.
	let actionsTarget = null;
	if ( unlockedPatternInfo ) {
		if ( unlockedPatternInfo.postId ) {
			actionsTarget = {
				postType: unlockedPatternInfo.postType,
				postId: unlockedPatternInfo.postId,
			};
		}
	} else if ( ! props.title && ! stylesCanvasTitle && postType && postId ) {
		actionsTarget = { postType, postId };
	}

	return (
		<div
			className={ clsx( 'editor-document-bar', {
				'is-global': isGlobal,
			} ) }
		>
			{ isNotFound ? (
				<WCText>{ __( 'Document not found' ) }</WCText>
			) : (
				<div className="editor-document-bar__title">
					{ icon && (
						<BlockIcon
							className="editor-document-bar__icon"
							icon={ icon }
						/>
					) }
					<WCText size="body" as="h1" color="inherit">
						<span className="editor-document-bar__post-title">
							{ title ? stripHTML( title ) : __( 'No title' ) }
						</span>
					</WCText>
				</div>
			) }
			{ ! isNotFound && actionsTarget && props.showActions !== false && (
				<PostActions
					postType={ actionsTarget.postType }
					postId={ actionsTarget.postId }
					onActionPerformed={ props.onActionPerformed }
					align="center"
					toggle={
						<Button
							className="editor-document-bar__actions"
							size="compact"
							icon={ chevronDown }
							label={ __( 'Actions' ) }
							accessibleWhenDisabled
						/>
					}
				/>
			) }
		</div>
	);
}
