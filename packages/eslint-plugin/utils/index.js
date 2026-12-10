const { TRANSLATION_FUNCTIONS } = require( './constants' );
const { getTranslateFunctionArgs } = require( './get-translate-function-args' );
const { getTextContentFromNode } = require( './get-text-content-from-node' );
const { getTranslateFunctionName } = require( './get-translate-function-name' );
const { hasTruthyJsxAttribute } = require( './has-truthy-jsx-attribute' );
const isPackageInstalled = require( './is-package-installed' );

module.exports = {
	TRANSLATION_FUNCTIONS,
	getTranslateFunctionArgs,
	getTextContentFromNode,
	getTranslateFunctionName,
	hasTruthyJsxAttribute,
	isPackageInstalled,
};
