module.exports = function svgUrlLoader( content ) {
	const base64 = content.toString( 'base64' );
	return `export default "data:image/svg+xml;base64,${ base64 }"`;
};
module.exports.raw = true;
