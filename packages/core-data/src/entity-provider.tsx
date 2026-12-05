import type { EntityProviderProps } from './types';
import { PrivateEntityProvider } from './private-entity-provider';

/**
 * Context provider component for providing
 * an entity for a specific entity.
 *
 * @param props            The component's props.
 * @param props.kind       The entity kind.
 * @param props.type       The entity name.
 * @param props.id         The entity ID.
 * @param props.revisionId Optional revision ID. When set,
 *                         `useEntityProp` reads from the
 *                         revision record instead of the
 *                         current entity. Applies only to this
 *                         entity, not to others rendered within
 *                         it.
 * @param props.children   The children to wrap.
 *
 * @return The provided children, wrapped with
 *         the entity's context provider.
 */
export default function EntityProvider( {
	kind,
	type,
	id,
	revisionId,
	children,
}: EntityProviderProps ) {
	return (
		<PrivateEntityProvider
			kind={ kind }
			type={ type }
			id={ id }
			revisionId={ revisionId }
		>
			{ children }
		</PrivateEntityProvider>
	);
}
