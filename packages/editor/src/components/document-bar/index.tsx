import clsx from 'clsx';
import { __, isRTL, sprintf } from '@wordpress/i18n';
import { useSelect, useDispatch } from '@wordpress/data';
import {
	Button as WCButton,
	__experimentalText as WCText,
	__unstableMotion as motion,
	__unstableAnimatePresence as AnimatePresence,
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
const MotionButton = motion.create( WCButton );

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
 *                                for a template, or a page shown with its template, and the synced icon for a template part
 *                                or synced pattern.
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
	const hasBackButton =
		!! onNavigateToPreviousEntityRecord || !! unlockedPatternInfo;
	const entityTitle = isTemplate ? templateTitle : documentTitle;

	// Use pattern info if a pattern block is unlocked, otherwise use document/entity info
	const title =
		unlockedPatternInfo?.patternTitle ||
		props.title ||
		stylesCanvasTitle ||
		entityTitle;

	// Template parts and synced patterns are global: they are shared, and
	// changing one changes it everywhere it is shown.
	const isGlobal = unlockedPatternInfo
		? [ 'template-part', 'synced-pattern' ].includes(
				unlockedPatternInfo.type
			)
		: [ 'wp_template_part', 'wp_block' ].includes( postType ?? '' );

	// An icon that says what is being edited, unless the title is not the
	// document's own.
	let icon = props.icon;
	if ( ! icon && ! props.title && ! stylesCanvasTitle ) {
		const type = unlockedPatternInfo?.type ?? postType;
		if ( type === 'template-part' || type === 'wp_template_part' ) {
			icon = symbolFilled;
		} else if ( type === 'synced-pattern' || type === 'wp_block' ) {
			icon = symbol;
		} else if (
			! unlockedPatternInfo &&
			( isTemplate || isTemplatePreview )
		) {
			// A template, or a page shown with the template around it.
			icon = layout;
		}
	}

	// The document's actions act on the document itself, so they are left out
	// while a section of it is edited, and for a title that is not its own.
	const hasActions =
		! unlockedPatternInfo && ! props.title && ! stylesCanvasTitle;

	// Determine the back button action
	const handleBackClick = ( event: MouseEvent ) => {
		event.stopPropagation();
		if ( unlockedPatternInfo ) {
			stopEditingContentOnlySection();
		} else if ( onNavigateToPreviousEntityRecord ) {
			( onNavigateToPreviousEntityRecord as () => void )();
		}
	};

	const mountedRef = useRef( false );
	const slideFromEnd = isRTL() ? 'translateX(-15%)' : 'translateX(15%)';
	const slideFromStart = isRTL() ? 'translateX(15%)' : 'translateX(-15%)';
	useEffect( () => {
		mountedRef.current = true;
	}, [] );

	return (
		<div
			className={ clsx( 'editor-document-bar', {
				'has-back-button': hasBackButton,
				'is-global': isGlobal,
			} ) }
		>
			<AnimatePresence>
				{ hasBackButton && (
					<MotionButton
						className="editor-document-bar__back"
						icon={ isRTL() ? chevronRight : chevronLeft }
						// The visible label leaves where Back leads to be read
						// from the page around it, so the name says it.
						aria-label={
							unlockedPatternInfo && entityTitle
								? sprintf(
										/* translators: %s: Title of the page or template that the section being edited is part of. */
										__( 'Back to %s' ),
										stripHTML( entityTitle )
									)
								: undefined
						}
						onClick={ handleBackClick }
						size="compact"
						initial={
							mountedRef.current
								? { opacity: 0, transform: slideFromEnd }
								: false // Don't show entry animation when DocumentBar mounts.
						}
						animate={ { opacity: 1, transform: 'translateX(0%)' } }
						exit={ { opacity: 0, transform: slideFromEnd } }
						transition={
							isReducedMotion ? { duration: 0 } : undefined
						}
					>
						{ __( 'Back' ) }
					</MotionButton>
				) }
			</AnimatePresence>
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
						// Force entry animation when the back button is added or removed.
						key={ String( hasBackButton ) }
						initial={
							mountedRef.current
								? {
										opacity: 0,
										transform: hasBackButton
											? slideFromEnd
											: slideFromStart,
									}
								: false // Don't show entry animation when DocumentBar mounts.
						}
						animate={ {
							opacity: 1,
							transform: 'translateX(0%)',
						} }
						transition={
							isReducedMotion ? { duration: 0 } : undefined
						}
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
			{ ! isNotFound && hasActions && (
				<PostActions
					postType={ postType ?? undefined }
					postId={ postId ?? undefined }
					onActionPerformed={ props.onActionPerformed }
					icon={ chevronDown }
					label={ __( 'Document actions' ) }
					align="center"
					className="editor-document-bar__actions"
					size="compact"
				/>
			) }
		</div>
	);
}
