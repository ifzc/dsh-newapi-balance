// Optional source build: install sucrase@3.35.1, then `node build.mjs`.
// The production browser bundle, client.js, is emitted alongside this file.
import { createRequire } from 'node:module'
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const require = createRequire(import.meta.url)
const { transform } = require('sucrase')
const src = await readFile(resolve('src/client.jsx'), 'utf8')
const output = transform(src, { transforms: ['jsx'], jsxPragma: 'h', jsxFragmentPragma: 'React.Fragment', production: true }).code
await writeFile(resolve('client.js'), output.replace(/\r?\n*$/, '\n'))
