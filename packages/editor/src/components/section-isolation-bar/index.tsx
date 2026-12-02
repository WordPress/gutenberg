import { __, sprintf } from '@wordpress/i18n';
import { useSelect, useDispatch, useRegistry } from '@wordpress/data';
import { useEffect, useRef, useState } from '@wordpress/element';
import clsx from 'clsx';
import { Button } from '@wordpress/components';
import { Text } from '@wordpress/ui';
import { store as blockEditorStore } from '@wordpress/block-editor';
import { store as coreStore } from '@wordpress/core-data';
import { store as noticesStore } from '@wordpress/notices';
import { Icon, symbol, symbolFilled } from '@wordpress/icons';
import { unlock } from '../../lock-unlock';
import useEditedSectionDetails from '../document-bar/useEditedSectionDetails';

interface EditedSection {
	patternTitle: string;
	type: 'pattern' | 'synced-pattern' | 'template-part';
	postType?: string;
	postId?: string | number;
	area?: string;
}

/**
 * Says, in words, what editing this element changes beyond the page.
 *
 * @param section The edited section's details.
 * @return The message, or nothing for a local element.
 */
function getScopeMessage( section: EditedSection ) {
	if ( section.type === 'template-part' ) {
		if ( section.area === 'header' ) {
			return __( 'Changes appear on every page that uses this header.' );
		}
		if ( section.area === 'footer' ) {
			return __( 'Changes appear on every page that uses this footer.' );
		}
		return __( 'Changes appear everywhere this template part is used.' );
	}
	if ( section.type === 'synced-pattern' ) {
		return __( 'Changes appear everywhere this pattern is used.' );
	}
	return undefined;
}

/**
 * Turns whatever a failed save left behind into a message for the user. It is
 * not always an `Error`: a REST failure arrives as a plain object.
 *
 * @param error    The error core-data recorded.
 * @param fallback Copy to use when the error has no message.
 * @return The message.
 */
function getErrorMessage( error: unknown, fallback: string ) {
	const message = ( error as { message?: unknown } | null )?.message;
	return typeof message === 'string' && message ? message : fallback;
}

/**
 * The bar above an element that is being edited in place, away from the page
 * around it. It names the element, says how far its changes reach, and closes
 * the edit: Save writes this element alone, Cancel puts it back as it was when
 * editing began, and Done leaves when nothing has changed.
 *
 * @param props           Component props.
 * @param props.isLeaving Whether the element has just been left, and the bar
 *                        is fading out with the rest of the isolation.
 */
export default function SectionIsolationBar( {
	isLeaving = false,
}: {
	isLeaving?: boolean;
} ) {
	const registry = useRegistry();
	// The hook is untyped JavaScript, documented as returning an object.
	const section = useEditedSectionDetails() as EditedSection | null;
	const postType = section?.postType;
	const postId = section?.postId;

	const { isDirty, isSaving } = useSelect(
		( select ) => {
			if ( ! postId ) {
				return { isDirty: false, isSaving: false };
			}
			const { hasEditsForEntityRecord, isSavingEntityRecord } =
				select( coreStore );
			return {
				isDirty: hasEditsForEntityRecord(
					'postType',
					postType!,
					postId
				),
				isSaving: isSavingEntityRecord( 'postType', postType!, postId ),
			};
		},
		[ postType, postId ]
	);

	const { stopEditingContentOnlySection } = unlock(
		useDispatch( blockEditorStore )
	);
	const { saveEditedEntityRecord, clearEntityRecordEdits, editEntityRecord } =
		useDispatch( coreStore );
	const { createSuccessNotice, createErrorNotice } =
		useDispatch( noticesStore );

	/*
	 * The element's unsaved edits as they stood when editing began, which is
	 * what Cancel restores. Taken once per element: the bar mounts with the
	 * isolation, but the entity may only resolve a moment later.
	 */
	const snapshotRef = useRef<
		| { postId: string | number; edits?: Record< string, unknown > }
		| undefined
	>( undefined );
	useEffect( () => {
		if ( ! postId ) {
			return;
		}
		snapshotRef.current = {
			postId,
			edits: registry
				.select( coreStore )
				.getEntityRecordEdits( 'postType', postType!, postId ),
		};
	}, [ registry, postType, postId ] );

	/*
	 * Leaving, the store no longer has an element being edited, but the bar
	 * still has to show what it showed while it fades out, rather than
	 * blanking or switching its buttons on the way.
	 */
	const [ lastShown, setLastShown ] = useState<
		{ section: EditedSection; isDirty: boolean } | undefined
	>( undefined );
	if (
		section &&
		! isLeaving &&
		( lastShown?.section !== section || lastShown?.isDirty !== isDirty )
	) {
		setLastShown( { section, isDirty } );
	}
	const shown = isLeaving || ! section ? lastShown : { section, isDirty };

	const message = shown ? getScopeMessage( shown.section ) : undefined;
	const title = shown?.section.patternTitle ?? '';

	function cancel() {
		const snapshot = snapshotRef.current;
		if ( postType && postId && snapshot?.postId === postId ) {
			clearEntityRecordEdits( 'postType', postType, postId );
			if ( snapshot.edits ) {
				editEntityRecord(
					'postType',
					postType,
					postId,
					snapshot.edits
				);
			}
		}
		stopEditingContentOnlySection();
	}

	async function save() {
		if ( ! postType || ! postId ) {
			return;
		}
		await saveEditedEntityRecord( 'postType', postType, postId );
		const error = registry
			.select( coreStore )
			.getLastEntitySaveError( 'postType', postType, postId );
		if ( error ) {
			createErrorNotice(
				getErrorMessage(
					error,
					sprintf(
						/* translators: %s: Name of the element being edited, such as Header. */
						__( '%s could not be saved.' ),
						title
					)
				),
				{ type: 'snackbar' }
			);
			return;
		}
		createSuccessNotice(
			sprintf(
				/* translators: %s: Name of the element being edited, such as Header. */
				__( '%s saved.' ),
				title
			),
			{ type: 'snackbar' }
		);
		stopEditingContentOnlySection();
	}

	if ( ! shown ) {
		return null;
	}

	return (
		<div
			className={ clsx( 'editor-section-isolation-bar', {
				'is-leaving': isLeaving,
			} ) }
			role="region"
			aria-label={ __( 'Editing in place' ) }
		>
			<div className="editor-section-isolation-bar__label">
				{ message && (
					<Icon
						className="editor-section-isolation-bar__icon"
						icon={
							shown.section.type === 'template-part'
								? symbolFilled
								: symbol
						}
					/>
				) }
				<Text
					variant="heading-md"
					className="editor-section-isolation-bar__title"
				>
					{ title }
				</Text>
				{ message && (
					<Text
						variant="body-md"
						className="editor-section-isolation-bar__message"
					>
						{ message }
					</Text>
				) }
			</div>
			<div className="editor-section-isolation-bar__actions">
				{ shown.isDirty ? (
					<>
						<Button
							size="compact"
							variant="tertiary"
							onClick={ cancel }
							disabled={ isSaving }
							accessibleWhenDisabled
						>
							{ __( 'Cancel' ) }
						</Button>
						<Button
							size="compact"
							variant="primary"
							onClick={ save }
							isBusy={ isSaving }
							disabled={ isSaving }
							accessibleWhenDisabled
						>
							{ __( 'Save' ) }
						</Button>
					</>
				) : (
					<Button
						size="compact"
						variant="secondary"
						onClick={ () => stopEditingContentOnlySection() }
					>
						{ __( 'Done' ) }
					</Button>
				) }
			</div>
		</div>
	);
}
