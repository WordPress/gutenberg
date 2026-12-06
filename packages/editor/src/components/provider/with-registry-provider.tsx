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

const withRegistryProvider = createHigherOrderComponent(
	( WrappedComponent: ComponentType< { registry: Registry } > ) =>
		( {
			useSubRegistry = true,
			...props
		}: {
			useSubRegistry?: boolean;
		} ) => {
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
				return <WrappedComponent registry={ registry } { ...props } />;
			}

			return (
				<RegistryProvider value={ subRegistry }>
					<WrappedComponent registry={ subRegistry } { ...props } />
				</RegistryProvider>
			);
		},
	'withRegistryProvider'
) as < P extends object >(
	WrappedComponent: ComponentType< P >
) => ComponentType< P & { useSubRegistry?: boolean } >;

export default withRegistryProvider;
