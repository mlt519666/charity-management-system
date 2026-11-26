import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import SwaggerParser from '@apidevtools/swagger-parser'

const source = new URL('../contracts/openapi/local-v1.json', import.meta.url)
const api = JSON.parse(await readFile(source, 'utf8'))
await SwaggerParser.validate(api)
const controller = await readFile(new URL(
  '../services/backend/src/main/java/cn/charity/platform/LocalApi.java', import.meta.url,
), 'utf8')
const implemented = new Set(Array.from(
  controller.matchAll(/@(Get|Post|Put)Mapping\((?:value\s*=\s*)?"([^"]+)"/g),
  match => match[1].toLowerCase() + ' ' + match[2],
))
const documented = new Set(Object.entries(api.paths).flatMap(
  ([path, handlers]) => Object.keys(handlers).map(method => method + ' ' + path),
))
assert.deepEqual(documented, implemented)
console.log('OpenAPI structure and ' + documented.size + ' controller routes verified.')
