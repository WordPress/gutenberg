self.addEventListener( 'install', () => self.skipWaiting() );

self.addEventListener( 'fetch', ( event ) => {
	if (
		new URL( event.request.url ).pathname.endsWith(
			'/gutenberg-test-iframed-service-worker.css'
		)
	) {
		event.respondWith(
			new Response( 'body{accent-color:rgb(1, 2, 3)}', {
				headers: { 'Content-Type': 'text/css' },
			} )
		);
	}
} );
