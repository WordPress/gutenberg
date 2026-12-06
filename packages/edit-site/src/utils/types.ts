declare global {
	interface Window {
		// Printed on `admin_head` by Core for `wp_theme_preview` requests.
		WP_BLOCK_THEME_ACTIVATE_NONCE?: string;
	}
}

export {};
