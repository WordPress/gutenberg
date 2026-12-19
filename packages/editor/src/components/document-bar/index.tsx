import clsx from 'clsx';
import { __, isRTL, sprintf } from '@wordpress/i18n';
import { useSelect, useDispatch } from '@wordpress/data';
import {
	Button as WCButton,
	__experimentalText as WCText,
	__unstableMotion as motion,
	type IconType,
} from '@wordpress/components';
import { BlockIcon, store as blockEditorStore } from '@wordpress/block-editor';
import {
	chevronDown,
	chevronLeft,
	chevronRight,
	layout,
	symbol,
	symbolFilled,
} from '@wordpress/icons';
import {
	store as coreStore,
	privateApis as coreDataPrivateApis,
} from '@wordpress/core-data';
import { store as commandsStore } from '@wordpress/commands';
import type { MouseEvent } from 'react';
import { useRef, useEffect } from '@wordpress/element';
import { useReducedMotion } from '@wordpress/compose';
import { __unstableStripHTML as stripHTML } from '@wordpress/dom';
import { TEMPLATE_POST_TYPES } from '../../store/constants';
import { store as editorStore } from '../../store';
import { getStylesCanvasTitle } from '../styles-canvas';
import { unlock } from '../../lock-unlock';
import useEditedSectionDetails from './useEditedSectionDetails';
import PostActions from '../post-actions';

const { getTemplateInfo } = unlock( coreDataPrivateApis );

/**
 * This component renders a navigation bar at the top of the editor. It displays the title of the current document,
 * a back button (if applicable), a command center button, and a menu of the document's actions. It also handles
 * different states of the document, such as "not found" or "unsynced".
 *
 * @example
 * ```jsx
 * <DocumentBar />
 * ```
 *
 * @param props                   The component props.
 * @param props.title             A title for the document, defaulting to the document or template title currently being edited.
 * @param props.icon              An icon for the document. Defaults to one that says what is being edited: the layout icon
 *                                for a template, or a document shown with its template, and the synced icon for a
 *                                template part or synced pattern.
 * @param props.onActionPerformed Called after an action from the document's menu runs.
 *
 * @return The rendered DocumentBar component.
 */
export default function DocumentBar( props: {
	title?: string;
	icon?: IconType;
	onActionPerformed?: ( actionId: string, items: unknown[] ) => void;
} ) {
	// Get action to lock the pattern design
	const { stopEditingContentOnlySection } = unlock(
		useDispatch( blockEditorStore )
	);

	// Get details about the currently edited content-only section
	const unlockedPatternInfo = useEditedSectionDetails();

	const {
		postId,
		postType,
		documentTitle,
		isNotFound,
		templateTitle,
		onNavigateToPreviousEntityRecord,
		isTemplatePreview,
		stylesCanvasTitle,
	} = useSelect( ( select ) => {
		const {
			getCurrentPostType,
			getCurrentPostId,
			getEditorSettings,
			getRenderingMode,
		} = select( editorStore );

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
		const { getStylesPath, getShowStylebook } = unlock(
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
			documentTitle: _document.title,
			isNotFound:
				! _document &&
				! isResolvingSelector( 'getEditedEntityRecord', [
					'postType',
					_postType,
					_postId,
				] ),
			templateTitle: _templateInfo.title,
			onNavigateToPreviousEntityRecord:
				getEditorSettings().onNavigateToPreviousEntityRecord,
			isTemplatePreview: getRenderingMode() === 'template-locked',
			stylesCanvasTitle: _stylesCanvasTitle,
		};
	}, [] );

	const { open: openCommandCenter } = useDispatch( commandsStore );
	const isReducedMotion = useReducedMotion();

	const isTemplate = TEMPLATE_POST_TYPES.includes( postType! );
	const entityTitle = isTemplate ? templateTitle : documentTitle;

	const isEditingGlobalInPlace = [
		'template-part',
		'synced-pattern',
	].includes( unlockedPatternInfo?.type ?? '' );
	const isGlobal =
		isEditingGlobalInPlace ||
		[ 'wp_template_part', 'wp_block' ].includes( postType ?? '' );

	/*
	 * Back, as a plain Back rather than a trail that would suggest a
	 * hierarchy, is the one way out of an element edited in place, and of
	 * one navigated to from the document that shows it.
	 */
	const hasBackButton =
		!! unlockedPatternInfo || !! onNavigateToPreviousEntityRecord;

	/*
	 * A global element is opened from the button laid over it in the canvas.
	 * Focus moves from that button to Back, so it is never left with nowhere
	 * to be, and Back takes it back to the button. Focus somewhere else, such
	 * as the sidebar, stays where it is.
	 */
	const backRef = useRef< HTMLButtonElement >( null );
	useEffect( () => {
		const back = backRef.current;
		if ( ! isEditingGlobalInPlace || ! back ) {
			return;
		}
		const active = back.ownerDocument.activeElement;
		if (
			! active ||
			active === back.ownerDocument.body ||
			active.tagName === 'IFRAME' ||
			!! active.closest( '.editor-visual-editor' )
		) {
			back.focus();
		}
	}, [ isEditingGlobalInPlace ] );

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
		} else if ( isTemplate || isTemplatePreview ) {
			// The page is shown with the template around it.
			icon = layout;
		}
	}

	// The document the menu acts on: the element being edited in place, if it
	// is saved to an entity of its own, or else the document itself.
	let actionsTarget: { postType?: string; postId?: string | number } | null =
		null;
	if ( unlockedPatternInfo ) {
		if ( unlockedPatternInfo.postId ) {
			actionsTarget = {
				postType: unlockedPatternInfo.postType,
				postId: unlockedPatternInfo.postId,
			};
		}
	} else if ( ! props.title && ! stylesCanvasTitle ) {
		actionsTarget = {
			postType: postType ?? undefined,
			postId: postId ?? undefined,
		};
	}

	const handleBackClick = ( event: MouseEvent ) => {
		event.stopPropagation();
		if ( unlockedPatternInfo ) {
			stopEditingContentOnlySection();
		} else if ( onNavigateToPreviousEntityRecord ) {
			( onNavigateToPreviousEntityRecord as () => void )();
		}
	};

	const mountedRef = useRef( false );
	useEffect( () => {
		mountedRef.current = true;
	}, [] );

	// The back button and the title slide in, unless the bar is new.
	const getEntrance = ( from: string ) =>
		mountedRef.current
			? { opacity: 0, transform: `translateX(${ from })` }
			: false;
	const transition = isReducedMotion ? { duration: 0 } : undefined;

	return (
		<div
			className={ clsx( 'editor-document-bar', {
				'has-back-button': hasBackButton,
				'is-global': isGlobal,
			} ) }
		>
			{ hasBackButton && (
				<motion.div
					className="editor-document-bar__back-wrapper"
					initial={ getEntrance( '-15%' ) }
					animate={ { opacity: 1, transform: 'translateX(0%)' } }
					transition={ transition }
				>
					<WCButton
						ref={ backRef }
						className="editor-document-bar__back"
						icon={ isRTL() ? chevronRight : chevronLeft }
						// Names where it leads, which the visible label leaves
						// to be read from the page around it.
						aria-label={
							unlockedPatternInfo && entityTitle
								? sprintf(
										/* translators: %s: Title of the page or template that shows the element being edited. */
										__( 'Back to %s' ),
										stripHTML( entityTitle )
									)
								: undefined
						}
						onClick={ handleBackClick }
						size="compact"
					>
						{ __( 'Back' ) }
					</WCButton>
				</motion.div>
			) }
			{ isNotFound ? (
				<WCText>{ __( 'Document not found' ) }</WCText>
			) : (
				<WCButton
					className="editor-document-bar__command"
					onClick={ () => openCommandCenter() }
					size="compact"
				>
					<motion.div
						className="editor-document-bar__title"
						// Force an entrance when the back button comes or goes.
						key={ String( hasBackButton ) }
						initial={ getEntrance(
							hasBackButton ? '15%' : '-15%'
						) }
						animate={ {
							opacity: 1,
							transform: 'translateX(0%)',
						} }
						transition={ transition }
					>
						{ icon && (
							<BlockIcon
								className="editor-document-bar__icon"
								icon={ icon }
							/>
						) }
						<WCText size="body" as="h1" color="inherit">
							<span className="editor-document-bar__post-title">
								{ title
									? stripHTML( title )
									: __( 'No title' ) }
							</span>
						</WCText>
					</motion.div>
				</WCButton>
			) }
			{ ! isNotFound && actionsTarget && (
				<PostActions
					postType={ actionsTarget.postType }
					postId={ actionsTarget.postId }
					onActionPerformed={ props.onActionPerformed }
					icon={ chevronDown }
					align="center"
					className="editor-document-bar__actions"
					size="compact"
				/>
			) }
		</div>
	);
}
