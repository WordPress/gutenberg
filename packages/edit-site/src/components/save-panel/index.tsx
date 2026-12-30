import clsx from 'clsx';
import { NavigableRegion } from '@wordpress/admin-ui';
import { Button as WCButton, Modal } from '@wordpress/components';
import { useDispatch, useSelect } from '@wordpress/data';
import { __, sprintf } from '@wordpress/i18n';
import {
	store as coreStore,
	privateApis as coreDataPrivateApis,
	type CoreDataPrivateApis,
} from '@wordpress/core-data';
import { privateApis as routerPrivateApis } from '@wordpress/router';
import { useEffect } from '@wordpress/element';
import { store as editSiteStore } from '../../store';
import { unlock } from '../../lock-unlock';
import { useActivateTheme } from '../../utils/use-activate-theme';
import { useActualCurrentTheme } from '../../utils/use-actual-current-theme';
import { isPreviewingTheme } from '../../utils/is-previewing-theme';
import type { EntitiesSavedStatesProps } from './types';

const { useLocation } = unlock( routerPrivateApis );
const { EntitiesSavedStatesExtensible, useEntitiesSavedStatesIsDirty } =
	unlock( coreDataPrivateApis );

type PendingExit = NonNullable<
	ReturnType<
		CoreDataPrivateApis[ 'useExitWithUnsavedChanges' ]
	>[ 'pendingExit' ]
>;

const EntitiesSavedStatesForPreview = ( {
	onClose,
	renderDialog,
	variant,
	onSave: onSaveProp,
	secondaryAction,
}: EntitiesSavedStatesProps ) => {
	const isDirtyProps = useEntitiesSavedStatesIsDirty();
	let activateSaveLabel, successNoticeContent;
	if ( isDirtyProps.isDirty ) {
		activateSaveLabel = __( 'Activate & Save' );
		successNoticeContent = __( 'Theme activated and site updated.' );
	} else {
		activateSaveLabel = __( 'Activate' );
		successNoticeContent = __( 'Theme activated.' );
	}

	const currentTheme = useActualCurrentTheme();

	const previewingTheme = useSelect(
		( select ) => select( coreStore ).getCurrentTheme(),
		[]
	);

	const additionalPrompt = (
		<p>
			{ sprintf(
				/* translators: 1: The name of active theme, 2: The name of theme to be activated. */
				__(
					'Saving your changes will change your active theme from %1$s to %2$s.'
				),
				currentTheme?.name?.rendered ?? '...',
				previewingTheme?.name?.rendered ?? '...'
			) }
		</p>
	);

	const activateTheme = useActivateTheme();
	const onSave = async () => {
		await activateTheme();
		onSaveProp?.();
	};

	return (
		<EntitiesSavedStatesExtensible
			{ ...{
				...isDirtyProps,
				additionalPrompt,
				close: onClose,
				onSave,
				saveEnabled: true,
				saveLabel: activateSaveLabel,
				renderDialog,
				variant,
				successNoticeContent,
				secondaryAction,
			} }
		/>
	);
};

const EntitiesSavedStatesDefault = ( {
	onClose,
	renderDialog,
	variant,
	onSave,
	secondaryAction,
}: EntitiesSavedStatesProps ) => {
	const isDirtyProps = useEntitiesSavedStatesIsDirty();
	return (
		<EntitiesSavedStatesExtensible
			{ ...isDirtyProps }
			close={ onClose }
			renderDialog={ renderDialog }
			variant={ variant }
			onSave={ onSave }
			secondaryAction={ secondaryAction }
		/>
	);
};

const _EntitiesSavedStates = ( {
	onClose,
	renderDialog,
	variant,
	onSave,
	secondaryAction,
}: EntitiesSavedStatesProps ) => {
	if ( isPreviewingTheme() ) {
		return (
			<EntitiesSavedStatesForPreview
				onClose={ onClose }
				renderDialog={ renderDialog }
				variant={ variant }
				onSave={ onSave }
				secondaryAction={ secondaryAction }
			/>
		);
	}
	return (
		<EntitiesSavedStatesDefault
			onClose={ onClose }
			renderDialog={ renderDialog }
			variant={ variant }
			onSave={ onSave }
			secondaryAction={ secondaryAction }
		/>
	);
};

/**
 * The Review changes modal for a user leaving the site editor with unsaved
 * changes: saving continues to the link they followed.
 *
 * @param props             The component props.
 * @param props.pendingExit The exit from `useExitWithUnsavedChanges`.
 *
 * @return The modal.
 */
export function ExitSaveModal( { pendingExit }: { pendingExit: PendingExit } ) {
	return (
		<Modal
			className="edit-site-save-panel__modal"
			onRequestClose={ pendingExit.cancel }
			title={ __( 'Review changes' ) }
			size="small"
		>
			<_EntitiesSavedStates
				onClose={ pendingExit.cancel }
				onSave={ pendingExit.exit }
				secondaryAction={ {
					label: __( 'Leave without saving' ),
					onClick: pendingExit.exitWithoutSaving,
				} }
				variant="inline"
			/>
		</Modal>
	);
}

export default function SavePanel() {
	const { query } = useLocation();
	const { canvas = 'view' } = query;
	const { isSaveViewOpen, isDirty, isSaving } = useSelect( ( select ) => {
		const {
			__experimentalGetDirtyEntityRecords,
			isSavingEntityRecord,
			isResolving,
		} = select( coreStore );
		const dirtyEntityRecords = __experimentalGetDirtyEntityRecords();
		const isActivatingTheme = isResolving(
			// @ts-expect-error `activateTheme` is not a selector; `useActivateTheme` tracks the activation under this name.
			'activateTheme'
		);
		const { isSaveViewOpened } = unlock( select( editSiteStore ) );

		// The currently selected entity to display.
		// Typically template or template part in the site editor.
		return {
			isSaveViewOpen: isSaveViewOpened(),
			isDirty: dirtyEntityRecords.length > 0,
			isSaving:
				dirtyEntityRecords.some( ( record ) =>
					isSavingEntityRecord( record.kind, record.name, record.key )
				) || isActivatingTheme,
		};
	}, [] );
	const { setIsSaveViewOpened } = useDispatch( editSiteStore );
	const onClose = () => setIsSaveViewOpened( false );
	useEffect( () => {
		setIsSaveViewOpened( false );
	}, [ canvas, setIsSaveViewOpened ] );

	if ( canvas === 'view' ) {
		return isSaveViewOpen ? (
			<Modal
				className="edit-site-save-panel__modal"
				onRequestClose={ onClose }
				title={ __( 'Review changes' ) }
				size="small"
			>
				<_EntitiesSavedStates onClose={ onClose } variant="inline" />
			</Modal>
		) : null;
	}
	const activateSaveEnabled = isPreviewingTheme() || isDirty;
	const disabled = isSaving || ! activateSaveEnabled;
	return (
		<NavigableRegion
			className={ clsx( 'edit-site-layout__actions', {
				'is-entity-save-view-open': isSaveViewOpen,
			} ) }
			ariaLabel={ __( 'Save panel' ) }
		>
			<div
				className={ clsx( 'edit-site-editor__toggle-save-panel', {
					'screen-reader-text': isSaveViewOpen,
				} ) }
			>
				<WCButton
					__next40pxDefaultSize
					variant="secondary"
					className="edit-site-editor__toggle-save-panel-button"
					onClick={ () => setIsSaveViewOpened( true ) }
					aria-haspopup="dialog"
					disabled={ disabled }
					accessibleWhenDisabled
				>
					{ __( 'Open save panel' ) }
				</WCButton>
			</div>
			{ isSaveViewOpen && (
				<_EntitiesSavedStates onClose={ onClose } renderDialog />
			) }
		</NavigableRegion>
	);
}
