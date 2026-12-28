#!/usr/bin/env bash
# Rebuilds Gutenberg's packages after a change in packages/, without the
# TypeScript declarations and vendor files that `npm run build` also makes.
set -euo pipefail
cd "$( dirname "${BASH_SOURCE[0]}" )/../../.."
NODE_ENV=production PATH="$PWD/tools/build-scripts/node_modules/.bin:$PATH" wp-build
PATH="$PWD/tools/build-scripts/node_modules/.bin:$PATH" wp-scripts build-blocks-manifest \
	--input=build/scripts/block-library --output=build/scripts/block-library/blocks-manifest.php
