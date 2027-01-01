import { serialize } from '@wordpress/blocks';
import type { Block } from '@wordpress/blocks';
import { store as coreStore } from '@wordpress/core-data';
import { useDispatch } from '@wordpress/data';
import { useState, useCallback } from '@wordpress/element';
import useGenerateDefaultNavigationTitle from './use-generate-default-navigation-title';
import getUniqueNavigationMenuSlug from './get-unique-navigation-menu-slug';
import {
	getNavigationMenusBySlugArgs,
	SELECT_NAVIGATION_MENUS_ARGS,
} from '../constants';
import type {
	CreateNavigationMenuOptions,
	NavigationMenuRecord,
} from '../types';

export const CREATE_NAVIGATION_MENU_SUCCESS = 'success';
export const CREATE_NAVIGATION_MENU_ERROR = 'error';
export const CREATE_NAVIGATION_MENU_PENDING = 'pending';
export const CREATE_NAVIGATION_MENU_IDLE = 'idle';

export default function useCreateNavigationMenu( clientId?: string ) {
	const [ status, setStatus ] = useState( CREATE_NAVIGATION_MENU_IDLE );
	const [ value, setValue ] = useState< NavigationMenuRecord | null >( null );
	const [ error, setError ] = useState< string | null >( null );

	const { saveEntityRecord, editEntityRecord, invalidateResolution } =
		useDispatch( coreStore );
	const generateDefaultTitle = useGenerateDefaultNavigationTitle( clientId );

	// This callback uses data from the two placeholder steps and only creates
	// a new navigation menu when the user completes the final step.
	const create = useCallback(
		async (
			title: string | null = null,
			blocks: Block[] = [],
			postStatus?: string,
			options: CreateNavigationMenuOptions = {}
		) => {
			// Guard against creating Navigations without a title.
			// Note you can pass no title, but if one is passed it must be
			// a string otherwise the title may end up being empty.
			if ( title && typeof title !== 'string' ) {
				setError(
					'Invalid title supplied when creating Navigation Menu.'
				);
				setStatus( CREATE_NAVIGATION_MENU_ERROR );
				throw new Error(
					`Value of supplied title argument was not a string.`
				);
			}

			setStatus( CREATE_NAVIGATION_MENU_PENDING );
			setValue( null );
			setError( null );

			if ( ! title ) {
				title = await generateDefaultTitle().catch( ( err ) => {
					setError( err?.message );
					setStatus( CREATE_NAVIGATION_MENU_ERROR );
					throw new Error(
						'Failed to create title when saving new Navigation Menu.',
						{
							cause: err,
						}
					);
				} );
			}
			const record: {
				title: string | null;
				content: string;
				status?: string;
				slug?: string;
			} = {
				title,
				content: serialize( blocks ),
				status: postStatus,
			};

			// A block referencing its menu by slug needs the created menu to
			// adopt that slug, so that the reference resolves to it. Otherwise
			// a block that is going to reference the new menu by slug needs
			// one picked now, since WordPress gives a draft none.
			const slug =
				options.slug ??
				( options.assignUniqueSlug
					? await getUniqueNavigationMenuSlug( title ?? '' )
					: undefined );

			if ( slug ) {
				record.slug = slug;
			}

			// Return affords ability to await on this function directly
			return (
				saveEntityRecord(
					'postType',
					'wp_navigation',
					record
				) as Promise< NavigationMenuRecord >
			 )
				.then( ( response ) => {
					setValue( response );
					setStatus( CREATE_NAVIGATION_MENU_SUCCESS );

					// Slug references resolve against the Navigation Menus
					// collection, and against a query for the slug when that
					// collection does not match. Both have to be refetched
					// for a newly created menu to be resolvable.
					if ( slug ) {
						invalidateResolution(
							'getEntityRecords',
							SELECT_NAVIGATION_MENUS_ARGS
						);
						invalidateResolution(
							'getEntityRecords',
							getNavigationMenusBySlugArgs( slug )
						);
					}

					// Set the status to publish so that the Navigation block
					// shows up in the multi entity save flow.
					if ( postStatus !== 'publish' ) {
						editEntityRecord(
							'postType',
							'wp_navigation',
							response.id,
							{ status: 'publish' }
						);
					}

					return response;
				} )
				.catch( ( err: Error ) => {
					setError( err?.message );
					setStatus( CREATE_NAVIGATION_MENU_ERROR );
					throw new Error( 'Unable to save new Navigation Menu', {
						cause: err,
					} );
				} );
		},
		[
			saveEntityRecord,
			editEntityRecord,
			invalidateResolution,
			generateDefaultTitle,
		]
	);

	return {
		create,
		status,
		value,
		error,
		isIdle: status === CREATE_NAVIGATION_MENU_IDLE,
		isPending: status === CREATE_NAVIGATION_MENU_PENDING,
		isSuccess: status === CREATE_NAVIGATION_MENU_SUCCESS,
		isError: status === CREATE_NAVIGATION_MENU_ERROR,
	};
}
