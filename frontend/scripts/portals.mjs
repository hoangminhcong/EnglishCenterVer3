import { createServer, preview } from 'vite'
import { fileURLToPath } from 'node:url'

const configFile = fileURLToPath(new URL('../vite.config.ts', import.meta.url))
const servers = []
async function close() {
  await Promise.all(servers.map(server => server.close()))
}
try {
  for (const mode of ['staff', 'client']) {
    const options = { configFile, mode }
    if (process.argv.includes('--preview')) {
      const server = await preview(options)
      servers.push({ close: () => new Promise(resolve => server.httpServer.close(resolve)) })
      server.printUrls()
    } else {
      const server = await createServer(options)
      servers.push(server)
      await server.listen()
      server.printUrls()
    }
  }
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => void close().then(() => process.exit(0)))
} catch (error) {
  await close()
  console.error(error.message)
  process.exitCode = 1
}
