import { useEffect } from '@wordpress/element';
import { useDispatch, useRegistry } from '@wordpress/data';
import { store as noticesStore } from '@wordpress/notices';
import { __, _n, sprintf } from '@wordpress/i18n';
import withRegistryProvider from './with-registry-provider';
import { unlock } from '../../lock-unlock';
import { store as uploadStore } from '../../store';

const RESUME_NOTICE_ID = 'upload-media/resume-interrupted';

const MediaUploadProvider = withRegistryProvider( ( props: any ) => {
	const { children, settings } = props;
	const registry = useRegistry();
	const { updateSettings } = unlock( useDispatch( uploadStore ) );

	useEffect( () => {
		updateSettings( settings );
	}, [ settings, updateSettings ] );

	// Offer to resume uploads interrupted by a reload or crash.
	const uploadScope = settings?.uploadScope;
	useEffect( () => {
		let cancelled = false;
		const { createWarningNotice, removeNotice } =
			registry.dispatch( noticesStore );

		( async () => {
			const dispatch = unlock( registry.dispatch( uploadStore ) );
			await dispatch.loadInterruptedUploads();
			if ( cancelled ) {
				return;
			}

			const count = unlock(
				registry.select( uploadStore )
			).getInterruptedItems().length;
			if ( count === 0 ) {
				return;
			}

			createWarningNotice(
				sprintf(
					/* translators: %d: number of interrupted uploads. */
					_n(
						'%d media upload was interrupted.',
						'%d media uploads were interrupted.',
						count
					),
					count
				),
				{
					id: RESUME_NOTICE_ID,
					// Resume and Discard are the only ways to settle it.
					isDismissible: false,
					actions: [
						{
							label: __( 'Resume' ),
							onClick: () => {
								dispatch.resumeInterruptedUploads();
								removeNotice( RESUME_NOTICE_ID );
							},
						},
						{
							label: __( 'Discard' ),
							onClick: () => {
								dispatch.discardInterruptedUploads();
								removeNotice( RESUME_NOTICE_ID );
							},
						},
					],
				}
			);
		} )();

		return () => {
			cancelled = true;
			removeNotice( RESUME_NOTICE_ID );
		};
	}, [ registry, uploadScope ] );

	return <>{ children }</>;
} );

export default MediaUploadProvider;
