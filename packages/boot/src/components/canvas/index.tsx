import {
	useContext,
	useState,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
} from '@wordpress/element';
import { Spinner as WCSpinner } from '@wordpress/components';
import { useNavigate, useSearch } from '@wordpress/route';
import { __ } from '@wordpress/i18n';
import { inertValue } from '@wordpress/react-inert-value';
import { useSelect } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import { usePrevious } from '@wordpress/compose';
import { store as editorStore } from '@wordpress/editor';
import { store as bootStore } from '../../store';
import type { CanvasData } from '../../store/types';
import BootBackButton from './back-button';
import { useRail } from '../rail';
import HeaderToggle from '../site-rail/header-toggle';
import { getAdminBarItem } from '../site-rail/admin-bar';
import { RailPanelContext } from '../site-rail/panel-context';
import { PreviewHistoryContext } from '../site-rail/use-preview-history';
import SitePreview from './site-preview';
import useNavigateToEntityRecord, {
	useActionPerformed,
} from './use-navigate-to-entity-record';
import { getDeviceType } from './viewport';
import useOpenStylesFromRoute from './use-open-styles-from-route';
import useSaveDraftOnLeave from './use-save-draft-on-leave';

interface CanvasProps {
	canvas: CanvasData;
}

/**
 * Canvas component that dynamically loads and renders the lazy editor.
 *
 * @param {Object} props        - Component props
 * @param {Object} props.canvas - Canvas data containing postType and postId
 * @return Canvas surface with editor
 */
export default function Canvas( { canvas }: CanvasProps ) {
	const [ Editor, setEditor ] = useState< any >( null );
	const navigate = useNavigate();
	const { onNavigateToEntityRecord, onNavigateToPreviousEntityRecord } =
		useNavigateToEntityRecord( canvas.postType, canvas.postId );
	const onActionPerformed = useActionPerformed( canvas.postType );

	/*
	 * An entity can be asked to be edited at a particular width — a navigation
	 * overlay meant for mobile — and carries the width it was left at when
	 * returned to. Anything else opens at the default.
	 */
	const viewport = useSearch( {
		strict: false,
		select: ( search ) => ( search as { viewport?: string } ).viewport,
	} ) as string | undefined;

	/*
	 * Where clicking a previewed canvas goes, resolved the same way the editor
	 * resolves anywhere else it sends you to edit an entity, and whether it
	 * should go anywhere at all: a trashed entity has to be restored before it
	 * can be edited.
	 *
	 * The record is the one the editor loads for this canvas, so reading it
	 * here costs no request of its own.
	 */
	/*
	 * A route that names no entity leaves the editor to resolve one, which it
	 * does from the block templates only a block theme has. `undefined` while
	 * the theme is still being read.
	 */
	const hasEntity = !! ( canvas.postType && canvas.postId );
	const rail = useRail();
	const hasRail = !! rail;
	useOpenStylesFromRoute( hasRail );
	// The editor draws the open section's panel in the place the shell keeps
	// for it, between the rail and the editor.
	const railPanel = useContext( RailPanelContext );
	const previewHistory = useContext( PreviewHistoryContext );
	const editorRail = useMemo(
		() =>
			rail
				? {
						...rail,
						panelContainer: railPanel,
						previewHistory,
						// A route that names no entity shows the homepage.
						isHomepage: ! hasEntity,
					}
				: undefined,
		[ rail, railPanel, previewHistory, hasEntity ]
	);
	// With a section open beside it, the editor steps back to a preview of
	// the document, until asked to edit it again.
	const isBrowsing = !! rail?.openViewId;
	const isBlockTheme = useSelect(
		( select ) =>
			(
				select( coreStore ).getCurrentTheme() as
					{ is_block_theme?: boolean } | undefined
			 )?.is_block_theme,
		[]
	);

	const { editLink, isTrashed } = useSelect(
		( select ) => {
			if ( ! canvas.postType || ! canvas.postId ) {
				return { editLink: undefined, isTrashed: false };
			}

			const record = select( coreStore ).getEntityRecord(
				'postType',
				canvas.postType,
				canvas.postId
			) as { status?: string } | undefined;

			return {
				editLink: select( bootStore ).getEntityLink(
					canvas.postType,
					canvas.postId
				),
				isTrashed: record?.status === 'trash',
			};
		},
		[ canvas.postType, canvas.postId ]
	);

	/*
	 * Memoized because the editor provider pushes these settings into the store
	 * whenever their identity changes, and the callbacks have to stay stable for
	 * the block inspector to keep offering the same affordance.
	 */
	const settings = useMemo(
		() => ( {
			isPreviewMode: canvas.isPreview || isBrowsing,
			styles: canvas.isPreview
				? [ { css: 'body{min-height:100vh;}' } ]
				: [],
			onNavigateToEntityRecord,
			onNavigateToPreviousEntityRecord,
		} ),
		[
			canvas.isPreview,
			isBrowsing,
			onNavigateToEntityRecord,
			onNavigateToPreviousEntityRecord,
		]
	);

	useEffect( () => {
		// Dynamically import the lazy-editor module
		import( '@wordpress/lazy-editor' )
			.then( ( module ) => {
				setEditor( () => module.Editor );
			} )
			.catch( ( error ) => {
				// eslint-disable-next-line no-console
				console.error( 'Failed to load lazy editor:', error );
			} );
	}, [] );

	/*
	 * The editor keeps its canvas when it opens something else, scroll
	 * position included. Start each newly opened entity at its top, once the
	 * editor shows it, so the old one doesn't jump first.
	 */
	const containerRef = useRef< HTMLDivElement >( null );
	const editorEntity = useSelect( ( select ) => {
		const { getCurrentPostType, getCurrentPostId } = select( editorStore );
		const id = getCurrentPostId();
		return id ? `${ getCurrentPostType() }:${ id }` : null;
	}, [] );
	const previousEditorEntity = usePrevious( editorEntity );
	useSaveDraftOnLeave( editorEntity, previousEditorEntity );
	useLayoutEffect( () => {
		if (
			! previousEditorEntity ||
			! editorEntity ||
			previousEditorEntity === editorEntity
		) {
			return;
		}
		const iframe = containerRef.current?.querySelector< HTMLIFrameElement >(
			'iframe[name="editor-canvas"]'
		);
		iframe?.contentDocument?.scrollingElement?.scrollTo( 0, 0 );
	}, [ editorEntity, previousEditorEntity ] );

	// Nothing for the editor to open, so show the site the route configures.
	if ( ! hasEntity && isBlockTheme === false ) {
		return <SitePreview />;
	}

	// Show spinner while loading the editor module, and until it is known which
	// of the two this canvas is, so the wrong one is never shown first.
	if ( ! Editor || ( ! hasEntity && isBlockTheme === undefined ) ) {
		return (
			<div
				style={ {
					display: 'flex',
					justifyContent: 'center',
					alignItems: 'center',
					height: '100%',
					padding: '2rem',
				} }
			>
				<WCSpinner />
			</div>
		);
	}

	// Render back button in full-screen mode (when not preview)
	// Uses render prop pattern to receive fillProps from Slot
	// With a rail, the way out of the editor is the site editor's menu, in
	// the admin bar. On a page without an admin bar, the menu's button takes
	// the back button's place; with one, the header has no back button.
	const hasAdminBarMenu = hasRail && !! getAdminBarItem();
	const backButton =
		! canvas.isPreview && ! hasAdminBarMenu
			? ( { length }: { length: number } ) => {
					if ( length > 1 ) {
						return null;
					}
					return rail ? (
						<HeaderToggle rail={ rail } />
					) : (
						<BootBackButton length={ length } />
					);
				}
			: undefined;

	// Render the editor with canvas data
	return (
		<div
			ref={ containerRef }
			style={ { height: '100%', position: 'relative' } }
		>
			<div
				style={ { height: '100%' } }
				inert={ inertValue( canvas.isPreview ) }
			>
				<Editor
					postType={ canvas.postType }
					postId={ canvas.postId }
					renderingMode={ canvas.renderingMode }
					settings={ settings }
					backButton={ backButton }
					onActionPerformed={ onActionPerformed }
					initialViewport={ getDeviceType( viewport ) }
					rail={ editorRail }
				/>
			</div>
			{ canvas.isPreview && editLink && (
				<div
					onClick={
						isTrashed
							? undefined
							: () => navigate( { to: editLink } )
					}
					onKeyDown={ ( e ) => {
						if ( isTrashed ) {
							return;
						}
						if ( e.key === 'Enter' || e.key === ' ' ) {
							e.preventDefault();
							navigate( { to: editLink } );
						}
					} }
					style={ {
						position: 'absolute',
						inset: 0,
						cursor: isTrashed ? 'default' : 'pointer',
						zIndex: 1,
					} }
					role="button"
					tabIndex={ 0 }
					aria-disabled={ isTrashed }
					aria-label={ __( 'Edit' ) }
				/>
			) }
		</div>
	);
}
