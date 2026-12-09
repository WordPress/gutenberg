import { useDispatch, useRegistry, useSelect } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import { __, sprintf } from '@wordpress/i18n';
import {
	// eslint-disable-next-line @wordpress/use-recommended-components
	AlertDialog,
} from '@wordpress/ui';

/**
 * Whether a post has unsaved changes.
 *
 * @param postType The post's type.
 * @param postId   The post's id.
 * @return Whether it has unsaved changes.
 */
export function useHasUnsavedChanges(
	postType?: string,
	postId?: number | string
): boolean {
	return useSelect(
		( select ) =>
			!! postType &&
			postId !== undefined &&
			select( coreStore ).hasEditsForEntityRecord(
				'postType',
				postType,
				postId
			),
		[ postType, postId ]
	);
}

/**
 * Asks to discard a post's unsaved changes, then discards them.
 *
 * Each edited field is set back to its saved value, which core-data treats
 * as no edit at all, so the post is no longer marked unsaved. The discard
 * stays out of the undo history, so undoing can't bring the changes back.
 *
 * @param props          Component props.
 * @param props.postType The post's type.
 * @param props.postId   The post's id, or nothing to keep the dialog closed.
 * @param props.title    The post's title, for the question.
 * @param props.onClose  Called when the dialog closes, discarded or not.
 */
export default function DiscardChangesDialog( {
	postType,
	postId,
	title,
	onClose,
}: {
	postType: string;
	postId?: number | string;
	title: string;
	onClose: () => void;
} ) {
	const registry = useRegistry();
	const { editEntityRecord } = useDispatch( coreStore );

	const discard = () => {
		if ( postId === undefined ) {
			return;
		}
		const core = registry.select( coreStore );
		const edits = core.getEntityRecordEdits( 'postType', postType, postId );
		const saved = core.getRawEntityRecord(
			'postType',
			postType,
			postId
		) as Record< string, unknown > | undefined;
		if ( ! edits || ! saved ) {
			return;
		}
		editEntityRecord(
			'postType',
			postType,
			postId,
			Object.fromEntries(
				Object.keys( edits ).map( ( key ) => [ key, saved[ key ] ] )
			),
			{ undoIgnore: true }
		);
	};

	return (
		<AlertDialog.Root
			open={ postId !== undefined }
			onOpenChange={ ( open ) => ! open && onClose() }
			onConfirm={ () => {
				discard();
				onClose();
			} }
		>
			<AlertDialog.Popup
				intent="irreversible"
				title={ sprintf(
					/* translators: %s: The title of a page, template or pattern. */
					__( 'Discard unsaved changes to “%s”?' ),
					title
				) }
				description={ __(
					'It goes back to how it was last saved. This can’t be undone.'
				) }
				confirmButtonText={ __( 'Discard' ) }
			/>
		</AlertDialog.Root>
	);
}
