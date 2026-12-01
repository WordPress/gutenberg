export interface WindowWithWp {
	wp?: {
		media?: {
			view?: {
				settings?: {
					defaultProps?: {
						link?: string;
					};
				};
			};
		};
	};
}

export interface ImageMediaDetails {
	media_details?: {
		sizes?: Record< string, { source_url?: string } >;
	};
}
