import type { State } from './types';

/**
 * Returns whether the palette is scoped: it was opened with a context, and
 * something is registered in that context. A scope with nothing to suggest is
 * ignored, so that the palette does not open empty.
 *
 * @param state State tree.
 *
 * @return Whether the palette is scoped.
 */
export function hasActiveScope( state: State ) {
	const { openContext, commands, commandLoaders } = state;
	return (
		openContext !== null &&
		[
			...Object.values( commands ),
			...Object.values( commandLoaders ),
		].some( ( { context } ) => context === openContext )
	);
}

/**
 * Returns the context that decides which commands are contextual: the one the
 * palette is scoped to, if any, otherwise the one the screen set.
 *
 * @param state State tree.
 *
 * @return Context.
 */
export function getEffectiveContext( state: State ) {
	return hasActiveScope( state ) ? state.openContext : state.context;
}
