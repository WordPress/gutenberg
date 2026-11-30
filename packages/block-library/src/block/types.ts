export interface BlockAttributes extends Record< string, unknown > {
	ref?: number;
	content?: Record< string, unknown >;
}
