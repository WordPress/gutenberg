import { createBlock } from '@wordpress/blocks';
import { store as blockEditorStore } from '@wordpress/block-editor';
import { useDispatch, useRegistry, useSelect } from '@wordpress/data';
import { store as editorStore } from '@wordpress/editor';
import { __, sprintf } from '@wordpress/i18n';
import { plus } from '@wordpress/icons';
import {
	// The rail's views are built with `@wordpress/ui` throughout.
	// eslint-disable-next-line @wordpress/use-recommended-components
	IconButton,
} from '@wordpress/ui';
import { unlock } from '@wordpress/routes-lock-unlock';

const TEMPLATE_PART_BLOCK = 'core/template-part';

interface InsertableTemplatePart {
	slug: string;
	theme?: string;
	area?: string;
}

/**
 * Inserts a template part into the open template, where the inserter would
 * insert a block. Template parts belong in templates, so it shows only while
 * a template is open and can take one there.
 *
 * @param props              Component props.
 * @param props.templatePart The template part to insert.
 * @param props.title        The template part's title, for the label.
 */
export function InsertButton( {
	templatePart,
	title,
}: {
	templatePart: InsertableTemplatePart;
	title: string;
} ) {
	const rootClientId = useSelect( ( select ) => {
		if ( select( editorStore ).getCurrentPostType() !== 'wp_template' ) {
			return null;
		}
		const { getBlockInsertionPoint, getClosestAllowedInsertionPoint } =
			unlock( select( blockEditorStore ) );
		// The closest container that takes a template part, as the inserter
		// finds, or `null` when none does.
		return getClosestAllowedInsertionPoint(
			TEMPLATE_PART_BLOCK,
			getBlockInsertionPoint().rootClientId ?? ''
		) as string | null;
	}, [] );
	const registry = useRegistry();
	const { insertBlock } = useDispatch( blockEditorStore );

	if ( rootClientId === null ) {
		return null;
	}

	const onInsert = () => {
		const { getBlockInsertionPoint, getBlockOrder } =
			registry.select( blockEditorStore );
		const insertionPoint = getBlockInsertionPoint();
		// After the selected block when it's in the container, or else at the
		// container's end.
		const index =
			( insertionPoint.rootClientId ?? '' ) === rootClientId
				? insertionPoint.index
				: getBlockOrder( rootClientId ).length;
		insertBlock(
			createBlock( TEMPLATE_PART_BLOCK, {
				slug: templatePart.slug,
				theme: templatePart.theme,
				area: templatePart.area,
			} ),
			index,
			rootClientId || undefined
		);
	};

	return (
		<IconButton
			icon={ plus }
			size="small"
			variant="minimal"
			tone="neutral"
			/* translators: %s: template part title. */
			label={ sprintf( __( 'Insert %s' ), title ) }
			onClick={ onInsert }
		/>
	);
}
