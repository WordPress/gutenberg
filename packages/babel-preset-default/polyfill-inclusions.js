// Features that are always polyfilled, even when all the supported browsers
// implement them natively.
module.exports = [
	// Missing in Chrome 109, the last version available on Windows 7.
	'es.array.to-sorted',
	'es.promise.with-resolvers',
];
