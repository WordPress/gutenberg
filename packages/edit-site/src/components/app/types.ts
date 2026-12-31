/**
 * The location that the router passes to `beforeNavigate`.
 */
export interface RouteLocation {
	path: string;
	query: Record< string, unknown >;
}
