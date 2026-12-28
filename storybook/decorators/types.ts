/**
 * The stylesheets and wrapper classes of one global CSS option.
 */
export interface GlobalCSSConfig {
	/**
	 * Stylesheets injected into the document as text.
	 */
	lazyStyles: string[];
	/**
	 * URLs of stylesheets loaded with a `<link>` element.
	 */
	externalStyles: string[];
	/**
	 * Classes added to the wrapper element.
	 */
	classes: string[];
}
