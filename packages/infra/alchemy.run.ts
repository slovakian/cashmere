import * as Alchemy from 'alchemy'
import * as Cloudflare from '@alchemy.run/cloudflare'
import * as Effect from 'effect/Effect'

export default Alchemy.Stack(
  'CashmereWebStack',
  {
    providers: Cloudflare.providers(),
    state: Cloudflare.state(),
  },
  Effect.gen(function* () {
    const site = yield* Cloudflare.Website.StaticSite('CashmereWeb', {
      cwd: '../../apps/web',
      command: 'bun run build',
      outdir: 'dist',
      assets: {
        htmlHandling: 'auto-trailing-slash',
        notFoundHandling: 'none',
      },
      dev: {
        port: 4321,
      },
    })

    return {
      url: site.url,
    }
  })
)
