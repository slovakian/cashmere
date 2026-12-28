import { existsSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import { DIST_DIR, buildSite } from './build.ts'

const skipBuild = process.argv.includes('--no-build')
if (!skipBuild || !existsSync(resolve(DIST_DIR, 'index.html'))) {
  await buildSite()
}

const port = Number(process.env.PORT ?? '4321')

const server = Bun.serve({
  port,
  fetch(req) {
    const pathname = new URL(req.url).pathname
    const clean = pathname.replace(/^\/+/, '')
    let filePath = resolve(DIST_DIR, clean || 'index.html')
    if (!filePath.startsWith(DIST_DIR)) {
      return new Response('Not found', { status: 404 })
    }

    if (existsSync(filePath) && statSync(filePath).isDirectory()) {
      filePath = resolve(filePath, 'index.html')
    }
    if (!existsSync(filePath)) {
      return new Response('Not found', { status: 404 })
    }
    return new Response(Bun.file(filePath))
  },
})

console.log(`[cashmere/web] Serving ${DIST_DIR} at ${server.url.origin}`)
