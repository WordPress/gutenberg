import type { EditSiteState } from './types';

export function getRoutes( state: EditSiteState ) {
	return state.routes;
}
