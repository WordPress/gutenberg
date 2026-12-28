import type { Route } from './types';

export function registerRoute( route: Route ) {
	return {
		type: 'REGISTER_ROUTE',
		route,
	};
}

export function unregisterRoute( name: string ) {
	return {
		type: 'UNREGISTER_ROUTE',
		name,
	};
}
