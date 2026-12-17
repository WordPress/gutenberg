/**
 * Get the actual translation function name from a CallExpression callee.
 *
 * Returns the "__" part from __ or i18n.__, or an empty string for any other
 * callee.
 *
 * @param {import('estree').Expression | import('estree').Super} callee Callee node.
 * @return {string} Function name.
 */
function getTranslateFunctionName( callee ) {
	if ( callee.type === 'MemberExpression' ) {
		return callee.property.type === 'Identifier'
			? callee.property.name
			: '';
	}

	return callee.type === 'Identifier' ? callee.name : '';
}

module.exports = {
	getTranslateFunctionName,
};
