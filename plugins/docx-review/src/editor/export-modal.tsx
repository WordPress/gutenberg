import { Button as WCButton, Modal } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { groupLosses } from './export-groups.ts';
import { Losses } from './losses.tsx';
import type { Loss } from '../core/types.ts';

/**
 * Lists everything the converter has to say about an exported file.
 *
 * @param props
 * @param props.name    File name.
 * @param props.losses  What the converter reported. Every one is shown.
 * @param props.onClose Called to close.
 */
export function ExportModal( {
	name,
	losses,
	onClose,
}: {
	name: string;
	losses: Loss[];
	onClose: () => void;
} ) {
	const { missing, differs, other } = groupLosses( losses );
	return (
		<Modal
			title={ __( 'Export results' ) }
			onRequestClose={ onClose }
			size="medium"
			className="docx-review-results docx-review-export-results"
		>
			<p>
				{ sprintf(
					/* translators: %s: File name. */
					__( 'Downloaded %s. Read this before you share it.' ),
					name
				) }
			</p>
			{ missing.length > 0 && (
				<Losses
					title={ __( 'Not carried over' ) }
					help={ __(
						'These parts of the post or of your original file are not in the new file.'
					) }
					losses={ missing }
				/>
			) }
			{ differs.length > 0 && (
				<Losses
					title={ __( 'Check in Word' ) }
					help={ __(
						'These parts are in the file, but not as you see them in the post.'
					) }
					losses={ differs }
					hasCounts={ false }
				/>
			) }
			{ other.length > 0 && (
				<Losses
					title={ __( 'Also check' ) }
					help={ __(
						'Compare these parts of the file with the post.'
					) }
					losses={ other }
				/>
			) }
			<div className="docx-review-results__actions">
				<WCButton
					__next40pxDefaultSize
					variant="primary"
					onClick={ onClose }
				>
					{ __( 'Close' ) }
				</WCButton>
			</div>
		</Modal>
	);
}
