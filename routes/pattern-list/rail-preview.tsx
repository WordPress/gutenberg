import { Preview } from '@wordpress/lazy-editor';

/**
 * A pattern's or template part's blocks, drawn small, for the rail's hover
 * preview. It's the same preview the list's table and grid show.
 *
 * @param props         Component props.
 * @param props.content The serialized blocks to show.
 */
export function RailPreview( { content }: { content: string } ) {
	return <Preview content={ content } description="" />;
}
