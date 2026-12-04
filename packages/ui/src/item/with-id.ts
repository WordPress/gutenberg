import { enforceRenderProps } from '../utils/enforce-render-props';

/**
 * The control of a link or button row references the label, the
 * description and the meta by their ids. A `render` element, or the element
 * a `render` function returns, would otherwise replace the id with its own
 * and break the reference. A static row references nothing, so it leaves
 * the id to the consumer.
 *
 * @param render The `render` prop of the part.
 * @param id     The id the row references, if it references one.
 */
export function withId< TRender >( render: TRender, id: string | undefined ) {
	return id ? enforceRenderProps( render, { id } ) : render;
}
