import { useState } from '@wordpress/element';
import type { ComponentType } from 'react';
import { useRegistry, createRegistry, RegistryProvider } from '@wordpress/data';
import { createHigherOrderComponent } from '@wordpress/compose';
import { storeConfig as blockEditorStoreConfig } from '@wordpress/block-editor';
import { storeConfig } from '../../store';

type Registry = ReturnType< typeof useRegistry >;

function getSubRegistry(
	subRegistries: WeakMap< Registry, Registry >,
	registry: Registry,
	useSubRegistry: boolean
) {
	if ( ! useSubRegistry ) {
		return registry;
	}
	let subRegistry = subRegistries.get( registry );
	if ( ! subRegistry ) {
		subRegistry = createRegistry(
			{
				'core/block-editor': blockEditorStoreConfig,
			},
			registry
		);
		// Todo: The interface store should also be created per instance.
		subRegistry.registerStore( 'core/editor', storeConfig );
		subRegistries.set( registry, subRegistry );
	}
	return subRegistry;
}

const withRegistryProvider = < P extends object >(
	WrappedComponent: ComponentType< P & { registry?: Registry } >
) =>
	createHigherOrderComponent(
		( ( Component: ComponentType< P & { registry?: Registry } > ) =>
			( {
				useSubRegistry = true,
				...props
			}: P & { useSubRegistry?: boolean } ) => {
				const registry = useRegistry();
				const [ subRegistries ] = useState(
					() => new WeakMap< Registry, Registry >()
				);
				const subRegistry = getSubRegistry(
					subRegistries,
					registry,
					useSubRegistry
				);

				if ( subRegistry === registry ) {
					return (
						<Component
							registry={ registry }
							{ ...( props as P ) }
						/>
					);
				}

				return (
					<RegistryProvider value={ subRegistry }>
						<Component
							registry={ subRegistry }
							{ ...( props as P ) }
						/>
					</RegistryProvider>
				);
			} ) as any,
		'withRegistryProvider'
	)( WrappedComponent as ComponentType< any > ) as ComponentType<
		P & { useSubRegistry?: boolean }
	>;

export default withRegistryProvider;
