import { enforceRenderProps } from '../utils/enforce-render-props';

/**
 * Keeps the id that a link or button row references on a part, even when
 * its `render` element brings an id of its own. A static row references
 * nothing, so it leaves the id alone.
 *
 * @param render The `render` prop of the part.
 * @param id     The id the row references, if it references one.
 */
export function withId< TRender >( render: TRender, id: string | undefined ) {
	return id ? enforceRenderProps( render, { id } ) : render;
}
