import { useSelect, useDispatch } from '@wordpress/data';
import { Button as WCButton } from '@wordpress/components';
import { __, _n, sprintf } from '@wordpress/i18n';
import {
	store as coreStore,
	privateApis as coreDataPrivateApis,
} from '@wordpress/core-data';
import { displayShortcut } from '@wordpress/keycodes';
import { privateApis as routerPrivateApis } from '@wordpress/router';
import { store as editSiteStore } from '../../store';
import {
	currentlyPreviewingTheme,
	isPreviewingTheme,
} from '../../utils/is-previewing-theme';
import { unlock } from '../../lock-unlock';
import type { DirtyEntityRecord, SaveButtonProps } from './types';

const { useLocation } = unlock( routerPrivateApis );
const { useEntitiesSavedStatesIsDirty } = unlock( coreDataPrivateApis );

export default function SaveButton( {
	className = 'edit-site-save-button__button',
	variant = 'primary',
	showTooltip = true,
	showReviewMessage,
	icon,
	size,
	__next40pxDefaultSize = false,
}: SaveButtonProps ) {
	const { params } = useLocation();
	const { setIsSaveViewOpened } = useDispatch( editSiteStore );
	const { saveDirtyEntities } = unlock( useDispatch( coreStore ) );
	const { dirtyEntityRecords } = useEntitiesSavedStatesIsDirty();
	const { isSaving, isSaveViewOpen, previewingThemeName } = useSelect(
		( select ) => {
			const { isSavingEntityRecord, isResolving } = select( coreStore );
			const { isSaveViewOpened } = select( editSiteStore );
			const isActivatingTheme = isResolving(
				// @ts-expect-error `activateTheme` is not a selector; `useActivateTheme` tracks the activation under this name.
				'activateTheme'
			);
			const currentlyPreviewingThemeId = currentlyPreviewingTheme();
			return {
				isSaving:
					dirtyEntityRecords.some( ( record: DirtyEntityRecord ) =>
						isSavingEntityRecord(
							record.kind,
							record.name,
							record.key
						)
					) || isActivatingTheme,
				isSaveViewOpen: isSaveViewOpened(),
				// Do not call `getTheme` with null, it will cause a request to
				// the server.
				previewingThemeName: currentlyPreviewingThemeId
					? select( coreStore ).getTheme(
							currentlyPreviewingThemeId as string
						)?.name?.rendered
					: undefined,
			};
		},
		[ dirtyEntityRecords ]
	);
	const hasDirtyEntities = !! dirtyEntityRecords.length;
	let isOnlyCurrentEntityDirty: boolean | undefined;
	// Check if the current entity is the only entity with changes.
	// We have some extra logic for `wp_global_styles` for now, that
	// is used in navigation sidebar.
	if ( dirtyEntityRecords.length === 1 ) {
		if ( params.postId ) {
			isOnlyCurrentEntityDirty =
				`${ dirtyEntityRecords[ 0 ].key }` === params.postId &&
				dirtyEntityRecords[ 0 ].name === params.postType;
		} else if ( params.path?.includes( 'wp_global_styles' ) ) {
			isOnlyCurrentEntityDirty =
				dirtyEntityRecords[ 0 ].name === 'globalStyles';
		}
	}
	const disabled =
		isSaving || ( ! hasDirtyEntities && ! isPreviewingTheme() );
	const getLabel = () => {
		if ( isPreviewingTheme() ) {
			if ( isSaving ) {
				return sprintf(
					/* translators: %s: The name of theme to be activated. */
					__( 'Activating %s' ),
					previewingThemeName!
				);
			} else if ( disabled ) {
				return __( 'Saved' );
			} else if ( hasDirtyEntities ) {
				return sprintf(
					/* translators: %s: The name of theme to be activated. */
					__( 'Activate %s & Save' ),
					previewingThemeName!
				);
			}
			return sprintf(
				/* translators: %s: The name of theme to be activated. */
				__( 'Activate %s' ),
				previewingThemeName!
			);
		}
		if ( isSaving ) {
			return __( 'Saving' );
		}
		if ( disabled ) {
			return __( 'Saved' );
		}
		if ( ! isOnlyCurrentEntityDirty && showReviewMessage ) {
			return sprintf(
				// translators: %d: number of unsaved changes (number).
				_n(
					'Review %d change…',
					'Review %d changes…',
					dirtyEntityRecords.length
				),
				dirtyEntityRecords.length
			);
		}
		return __( 'Save' );
	};
	const label = getLabel();
	const onClick = isOnlyCurrentEntityDirty
		? () => saveDirtyEntities( { dirtyEntityRecords } )
		: () => setIsSaveViewOpened( true );
	return (
		<WCButton
			variant={ variant as NonNullable< SaveButtonProps[ 'variant' ] > }
			className={ className }
			aria-disabled={ disabled }
			aria-expanded={ isSaveViewOpen }
			isBusy={ isSaving }
			onClick={ disabled ? undefined : onClick }
			label={ label }
			/*
			 * We want the tooltip to show the keyboard shortcut only when the
			 * button does something, i.e. when it's not disabled.
			 */
			shortcut={ disabled ? undefined : displayShortcut.primary( 's' ) }
			/*
			 * Displaying the keyboard shortcut conditionally makes the tooltip
			 * itself show conditionally. This would trigger a full-rerendering
			 * of the button that we want to avoid. By setting `showTooltip`,
			 * the tooltip is always rendered even when there's no keyboard shortcut.
			 */
			showTooltip={ showTooltip }
			icon={ icon }
			__next40pxDefaultSize={ __next40pxDefaultSize }
			size={ size }
		>
			{ label }
		</WCButton>
	);
}
