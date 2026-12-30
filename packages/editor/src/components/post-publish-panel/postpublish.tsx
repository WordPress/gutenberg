import type { ReactNode } from 'react';
import {
	PanelBody,
	Button as WCButton,
	TextControl,
} from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { useCallback, useEffect, useState, useRef } from '@wordpress/element';
import { useSelect } from '@wordpress/data';
import { addQueryArgs, safeDecodeURIComponent } from '@wordpress/url';
import { decodeEntities } from '@wordpress/html-entities';
import { useCopyToClipboard } from '@wordpress/compose';
import { store as coreStore } from '@wordpress/core-data';
import { external } from '@wordpress/icons';
import { Link, VisuallyHidden } from '@wordpress/ui';
import { usePostScheduleLabel } from '../post-schedule/label';
import { store as editorStore } from '../../store';
import usePostViewTarget from '../../utils/use-post-view-target';

const POSTNAME = '%postname%';
const PAGENAME = '%pagename%';

/**
 * Returns URL for a future post.
 *
 * @param post Post object.
 *
 * @return PostPublish URL.
 */

const getFuturePostUrl = ( post: {
	slug: string;
	permalink_template: string;
} ) => {
	const { slug } = post;

	if ( post.permalink_template.includes( POSTNAME ) ) {
		return post.permalink_template.replace( POSTNAME, slug );
	}

	if ( post.permalink_template.includes( PAGENAME ) ) {
		return post.permalink_template.replace( PAGENAME, slug );
	}

	return post.permalink_template;
};

function CopyButton( { text }: { text: string } ) {
	const [ showCopyConfirmation, setShowCopyConfirmation ] = useState( false );
	const timeoutIdRef = useRef< ReturnType< typeof setTimeout > | undefined >(
		undefined
	);
	const ref = useCopyToClipboard( text, () => {
		setShowCopyConfirmation( true );
		if ( timeoutIdRef.current ) {
			clearTimeout( timeoutIdRef.current );
		}
		timeoutIdRef.current = setTimeout( () => {
			setShowCopyConfirmation( false );
		}, 4000 );
	} );

	useEffect( () => {
		return () => {
			if ( timeoutIdRef.current ) {
				clearTimeout( timeoutIdRef.current );
			}
		};
	}, [] );

	return (
		<WCButton __next40pxDefaultSize variant="secondary" ref={ ref }>
			{ showCopyConfirmation ? __( 'Copied!' ) : __( 'Copy' ) }
		</WCButton>
	);
}

export default function PostPublishPanelPostpublish( {
	focusOnMount,
	children,
}: {
	focusOnMount?: boolean;
	children?: ReactNode;
} ) {
	const { post, postType, isScheduled } = useSelect( ( select ) => {
		const {
			getEditedPostAttribute,
			getCurrentPost,
			isCurrentPostScheduled,
		} = select( editorStore );
		const { getPostType } = select( coreStore );

		return {
			post: getCurrentPost() as {
				id?: number;
				status?: string;
				type?: string;
				slug: string;
				permalink_template: string;
				link: string;
				title?: string;
			},
			postType: getPostType(
				getEditedPostAttribute( 'type' ) as string
			) as
				| {
						labels?: {
							singular_name?: string;
							view_item?: string;
							add_new_item?: string;
						};
				  }
				| undefined,
			isScheduled: isCurrentPostScheduled(),
		};
	}, [] );

	const postLabel = postType?.labels?.singular_name;
	const viewPostLabel = postType?.labels?.view_item;
	const addNewPostLabel = postType?.labels?.add_new_item;
	const link =
		post.status === 'future' ? getFuturePostUrl( post ) : post.link;
	const addLink = addQueryArgs( 'post-new.php', {
		post_type: post.type,
	} );
	const linkTarget = usePostViewTarget( post.id, link );

	const postLinkRef = useCallback(
		( node: HTMLAnchorElement | null ) => {
			if ( focusOnMount && node ) {
				node.focus();
			}
		},
		[ focusOnMount ]
	);

	const scheduleLabel = usePostScheduleLabel( { full: true } );
	const postPublishNonLinkHeader = isScheduled
		? sprintf(
				// translators: %s: Date and time the post will go live, e.g. "March 15, 2027 10:00 am UTC".
				__( 'is now scheduled. It will go live on %s.' ),
				scheduleLabel
			)
		: __( 'is now live.' );

	return (
		<div className="post-publish-panel__postpublish">
			<PanelBody className="post-publish-panel__postpublish-header">
				<Link
					ref={ postLinkRef }
					href={ link }
					target={ linkTarget }
					openInNewTab
				>
					{ decodeEntities( post.title ?? '' ) || __( '(no title)' ) }
				</Link>{ ' ' }
				{ postPublishNonLinkHeader }
			</PanelBody>
			<PanelBody>
				<p className="post-publish-panel__postpublish-subheader">
					<strong>{ __( 'What’s next?' ) }</strong>
				</p>
				<div className="post-publish-panel__postpublish-post-address-container">
					<TextControl
						className="post-publish-panel__postpublish-post-address"
						readOnly
						label={ sprintf(
							/* translators: %s: post type singular name */
							__( '%s address' ),
							postLabel ?? ''
						) }
						value={ safeDecodeURIComponent( link ) }
						onChange={ () => {} }
						onFocus={ ( event ) => event.target.select() }
					/>

					<div className="post-publish-panel__postpublish-post-address__copy-button-wrap">
						<CopyButton text={ link } />
					</div>
				</div>

				<div className="post-publish-panel__postpublish-buttons">
					{ ! isScheduled && (
						<WCButton
							variant="primary"
							href={ link }
							__next40pxDefaultSize
							icon={ external }
							iconPosition="right"
							target={ linkTarget }
						>
							{ viewPostLabel }
							<VisuallyHidden render={ <span /> }>
								{
									/* translators: accessibility text */
									__( '(opens in a new tab)' )
								}
							</VisuallyHidden>
						</WCButton>
					) }
					<WCButton
						variant={ isScheduled ? 'primary' : 'secondary' }
						__next40pxDefaultSize
						href={ addLink }
					>
						{ addNewPostLabel }
					</WCButton>
				</div>
			</PanelBody>
			{ children }
		</div>
	);
}
