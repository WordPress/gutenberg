import type { ReactNode } from 'react';
import { __ } from '@wordpress/i18n';
import { Icon as WCIcon, PanelBody } from '@wordpress/components';
import { useSelect } from '@wordpress/data';
import { wordpress } from '@wordpress/icons';
import { filterURLForDisplay } from '@wordpress/url';
import { store as coreStore } from '@wordpress/core-data';
import { decodeEntities } from '@wordpress/html-entities';
import { PrivatePostVisibility } from '../post-visibility';
import PostVisibilityLabel from '../post-visibility/label';
import { PrivatePostSchedule } from '../post-schedule';
import PostScheduleLabel from '../post-schedule/label';
import MaybeTagsPanel from './maybe-tags-panel';
import MaybePostFormatPanel from './maybe-post-format-panel';
import { store as editorStore } from '../../store';
import MaybeCategoryPanel from './maybe-category-panel';
import MaybeUploadMedia from './maybe-upload-media';

function PostPublishPanelPrepublish( { children }: { children?: ReactNode } ) {
	const {
		isBeingScheduled,
		isRequestingSiteIcon,
		hasPublishAction,
		siteIconUrl,
		siteTitle,
		siteHome,
	} = useSelect( ( select ) => {
		const { getCurrentPost, isEditedPostBeingScheduled } =
			select( editorStore );
		const { getEntityRecord, isResolving } = select( coreStore );
		const siteData = ( getEntityRecord(
			'root',
			'__unstableBase',
			undefined
		) || {} ) as {
			site_icon_url?: string;
			name?: string;
			home?: string;
		};
		const currentPost = getCurrentPost() as
			{ _links?: Record< string, unknown > } | undefined;

		return {
			hasPublishAction:
				currentPost?._links?.[ 'wp:action-publish' ] ?? false,
			isBeingScheduled: isEditedPostBeingScheduled(),
			isRequestingSiteIcon: isResolving( 'getEntityRecord', [
				'root',
				'__unstableBase',
				undefined,
			] ),
			siteIconUrl: siteData.site_icon_url,
			siteTitle: siteData.name,
			siteHome: siteData.home && filterURLForDisplay( siteData.home ),
		};
	}, [] );

	let siteIcon: ReactNode = (
		<WCIcon
			className="components-site-icon"
			size={ 36 }
			icon={ wordpress }
		/>
	);

	if ( siteIconUrl ) {
		siteIcon = (
			<img
				alt={ __( 'Site Icon' ) }
				className="components-site-icon"
				src={ siteIconUrl }
			/>
		);
	}

	if ( isRequestingSiteIcon ) {
		siteIcon = null;
	}

	let prePublishTitle, prePublishBodyText;

	if ( ! hasPublishAction ) {
		prePublishTitle = __( 'Are you ready to submit for review?' );
		prePublishBodyText = __(
			'Your work will be reviewed and then approved.'
		);
	} else if ( isBeingScheduled ) {
		prePublishTitle = __( 'Are you ready to schedule?' );
		prePublishBodyText = __(
			'Your work will be published at the specified date and time.'
		);
	} else {
		prePublishTitle = __( 'Are you ready to publish?' );
		prePublishBodyText = __(
			'Double-check your settings before publishing.'
		);
	}

	return (
		<div className="editor-post-publish-panel__prepublish">
			<div>
				<strong>{ prePublishTitle }</strong>
			</div>
			<p>{ prePublishBodyText }</p>
			<div className="components-site-card">
				{ siteIcon }
				<div className="components-site-info">
					<span className="components-site-name">
						{ decodeEntities( siteTitle ?? '' ) ||
							__( '(Untitled)' ) }
					</span>
					<span className="components-site-home">{ siteHome }</span>
				</div>
			</div>
			<MaybeUploadMedia />
			{ hasPublishAction && (
				<>
					<PanelBody
						initialOpen={ false }
						title={
							[
								__( 'Visibility:' ),
								<span
									className="editor-post-publish-panel__link"
									key="label"
								>
									<PostVisibilityLabel />
								</span>,
							] as unknown as string
						}
					>
						<PrivatePostVisibility showPopoverHeader={ false } />
					</PanelBody>
					<PanelBody
						initialOpen={ false }
						title={
							[
								__( 'Publish:' ),
								<span
									className="editor-post-publish-panel__link"
									key="label"
								>
									<PostScheduleLabel />
								</span>,
							] as unknown as string
						}
					>
						<PrivatePostSchedule
							showPopoverHeader={ false }
							isCompact={ false }
						/>
					</PanelBody>
				</>
			) }
			<MaybePostFormatPanel />
			<MaybeTagsPanel />
			<MaybeCategoryPanel />
			{ children }
		</div>
	);
}

export default PostPublishPanelPrepublish;
