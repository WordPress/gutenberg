import {
	Button as WCButton,
	Modal,
	Notice as WCNotice,
	__experimentalConfirmDialog as ConfirmDialog,
} from '@wordpress/components';
import { useState } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import { deleteOriginal, messageOf } from './api.ts';
import type { Report } from './api.ts';
import { groupImport } from './import-groups.ts';
import { Losses } from './losses.tsx';

function countsOf( stats: Report[ 'stats' ] ): string[] {
	const counts: Array< [ number, string ] > = [
		[
			stats.suggestions,
			/* translators: %d: Number of suggestions. */
			_n( '%d suggestion', '%d suggestions', stats.suggestions ),
		],
		[
			stats.comments,
			/* translators: %d: Number of comments. */
			_n( '%d comment', '%d comments', stats.comments ),
		],
		[
			stats.paragraphs,
			/* translators: %d: Number of paragraphs. */
			_n( '%d paragraph', '%d paragraphs', stats.paragraphs ),
		],
		[
			stats.tables,
			/* translators: %d: Number of tables. */
			_n( '%d table', '%d tables', stats.tables ),
		],
		[
			stats.footnotes,
			/* translators: %d: Number of footnotes. */
			_n( '%d footnote', '%d footnotes', stats.footnotes ),
		],
		[
			stats.images,
			/* translators: %d: Number of images. */
			_n( '%d image', '%d images', stats.images ),
		],
	];
	return counts
		.filter( ( [ count ] ) => count > 0 )
		.map( ( [ count, text ] ) => sprintf( text, count ) );
}

export function ResultsModal( {
	post,
	report,
	hasSource,
	onRemoved,
	onClose,
}: {
	post: number;
	report: Report;
	hasSource: boolean;
	onRemoved: () => void;
	onClose: () => void;
} ) {
	const [ isConfirming, setIsConfirming ] = useState( false );
	const [ isRemoving, setIsRemoving ] = useState( false );
	const [ error, setError ] = useState( '' );
	const { unsafe, review, lost, kept } = groupImport(
		report.losses,
		hasSource
	);

	const remove = async () => {
		setIsConfirming( false );
		setIsRemoving( true );
		setError( '' );
		try {
			await deleteOriginal( post );
			onRemoved();
		} catch ( reason ) {
			setError(
				messageOf(
					reason,
					__( 'The original file could not be removed. Try again.' )
				)
			);
		}
		setIsRemoving( false );
	};
	const counts = countsOf( report.stats );
	return (
		<Modal
			title={ __( 'Import results' ) }
			onRequestClose={ onClose }
			size="medium"
			className="docx-review-results"
		>
			<p>
				{ sprintf(
					/* translators: %s: File name. */
					__( 'Imported from %s:' ),
					report.fileName
				) }
			</p>
			{ unsafe.length > 0 && (
				<WCNotice status="warning" isDismissible={ false }>
					<Losses
						title={ __( 'Check before you open the Word file' ) }
						help={ __(
							'Only open the file in Word if you trust these sources.'
						) }
						losses={ unsafe }
						hasCounts={ false }
					/>
				</WCNotice>
			) }
			{ counts.length > 0 && (
				<ul>
					{ counts.map( ( text ) => (
						<li key={ text }>{ text }</li>
					) ) }
				</ul>
			) }
			{ report.stats.authors.length > 0 && (
				<p>
					{ sprintf(
						/* translators: %s: List of names. */
						__( 'Reviewers: %s' ),
						report.stats.authors
							.map( ( name ) => name || __( 'Unknown author' ) )
							.join( ', ' )
					) }
				</p>
			) }
			{ lost.length > 0 && (
				<Losses
					title={ __( 'Lost or changed' ) }
					help={ __( 'Compare these parts with your file.' ) }
					losses={ lost }
				/>
			) }
			{ review.length > 0 && (
				<Losses
					title={ __( 'When you review' ) }
					help={ __(
						'Nothing is missing here. Some suggestions work differently than in Word.'
					) }
					losses={ review }
					hasCounts={ false }
				/>
			) }
			{ kept.length > 0 && (
				<Losses
					title={ __( 'Not shown, but kept' ) }
					help={ __(
						'These parts return when you export the post as a Word document.'
					) }
					losses={ kept }
				/>
			) }
			{ report.losses.length === 0 && (
				<p>{ __( 'Everything in the file is in the post.' ) }</p>
			) }
			{ error && (
				<WCNotice status="error" isDismissible={ false }>
					{ error }
				</WCNotice>
			) }
			<ConfirmDialog
				size="medium"
				isOpen={ isConfirming }
				onConfirm={ remove }
				onCancel={ () => setIsConfirming( false ) }
				confirmButtonText={ __( 'Remove original file' ) }
			>
				{ __(
					'Remove the original Word file from the server? The post and its notes stay. An export then makes a new Word document, without the parts of the original that are not shown here. This cannot be undone.'
				) }
			</ConfirmDialog>
			<div className="docx-review-results__actions">
				{ hasSource && (
					<WCButton
						__next40pxDefaultSize
						variant="tertiary"
						isDestructive
						isBusy={ isRemoving }
						accessibleWhenDisabled
						disabled={ isRemoving }
						onClick={ () => setIsConfirming( true ) }
					>
						{ __( 'Remove original file' ) }
					</WCButton>
				) }
				<WCButton
					__next40pxDefaultSize
					variant="primary"
					onClick={ onClose }
				>
					{ __( 'Review the post' ) }
				</WCButton>
			</div>
		</Modal>
	);
}
