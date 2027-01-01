import { useMemo, forwardRef } from '@wordpress/element';
import type { ForwardedRef, ReactNode } from 'react';
import { useGlobalStylesRevisions } from '@wordpress/global-styles-ui';
import type { GlobalStylesConfig } from '@wordpress/global-styles-engine';
import StyleBook from '../style-book';
import { STYLE_BOOK_COLOR_GROUPS } from '../style-book/constants';
import { useGlobalStyles } from '../global-styles/hooks';

function StyleBookWithNavigation( {
	path,
	onPathChange,
	userConfig,
	forwardedRef,
	headerActions,
}: {
	path?: string;
	onPathChange?: ( path: string ) => void;
	userConfig?: GlobalStylesConfig;
	forwardedRef?: ForwardedRef< HTMLDivElement >;
	headerActions?: ReactNode;
} ) {
	return (
		<StyleBook
			ref={ forwardedRef }
			path={ path }
			userConfig={ userConfig }
			headerActions={ headerActions }
			isSelected={ ( blockName ) =>
				// Match '/blocks/core%2Fbutton' and
				// '/blocks/core%2Fbutton/typography', but not
				// '/blocks/core%2Fbuttons'.
				( path === `/blocks/${ encodeURIComponent( blockName ) }` ||
					path?.startsWith(
						`/blocks/${ encodeURIComponent( blockName ) }/`
					) ) as boolean
			}
			onSelect={ ( blockName ) => {
				if (
					STYLE_BOOK_COLOR_GROUPS.find(
						( group ) => group.slug === blockName
					)
				) {
					// Go to color palettes Global Styles.
					onPathChange?.( '/colors/palette' );
					return;
				}
				if ( blockName === 'typography' ) {
					// Go to typography Global Styles.
					onPathChange?.( '/typography' );
					return;
				}

				// Now go to the selected block.
				onPathChange?.( '/blocks/' + encodeURIComponent( blockName ) );
			} }
		/>
	);
}

function StylesCanvasRevisionStyleBook( {
	path,
	onPathChange,
	forwardedRef,
	headerActions,
}: {
	path?: string;
	onPathChange?: ( path: string ) => void;
	forwardedRef?: ForwardedRef< HTMLDivElement >;
	headerActions?: ReactNode;
} ) {
	const { user: userConfig } = useGlobalStyles();
	const { revisions, isLoading } = useGlobalStylesRevisions();

	const revisionId = useMemo( () => {
		const match = path?.match( /^\/revisions\/(.+)$/ );
		return match ? match[ 1 ] : null;
	}, [ path ] );

	const selectedRevision = useMemo( () => {
		if ( ! revisionId || ! revisions.length ) {
			return null;
		}
		return revisions.find(
			( revision ) => String( revision.id ) === String( revisionId )
		);
	}, [ revisionId, revisions ] );

	if ( isLoading ) {
		return headerActions;
	}

	return (
		<StyleBookWithNavigation
			forwardedRef={ forwardedRef }
			path={ path }
			onPathChange={ onPathChange }
			userConfig={ selectedRevision || userConfig }
			headerActions={ headerActions }
		/>
	);
}

/**
 * Style Book content component for global styles.
 * Provides the business logic for StyleBook behavior in the global styles context.
 *
 * @param props               Component props.
 * @param props.path          Current path in global styles.
 * @param props.onPathChange  Callback when the path changes.
 * @param props.headerActions Actions following the tabs.
 * @param ref                 Ref to the Style Book component.
 * @return The Style Book component.
 */
function StylesCanvasStyleBook(
	{
		path,
		onPathChange,
		headerActions,
	}: {
		path?: string;
		onPathChange?: ( path: string ) => void;
		headerActions?: ReactNode;
	},
	ref: ForwardedRef< HTMLDivElement >
) {
	if ( path?.startsWith( '/revisions' ) ) {
		return (
			<StylesCanvasRevisionStyleBook
				forwardedRef={ ref }
				path={ path }
				onPathChange={ onPathChange }
				headerActions={ headerActions }
			/>
		);
	}

	return (
		<StyleBookWithNavigation
			forwardedRef={ ref }
			path={ path }
			onPathChange={ onPathChange }
			headerActions={ headerActions }
		/>
	);
}

export default forwardRef( StylesCanvasStyleBook );
