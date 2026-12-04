import { buildServer } from './app'
import { publicUrls } from './urls'

const port = Number(process.env.LEAFY_PORT || process.argv[2] || 4300)
const srv = await buildServer()
const actual = await srv.start(port)
for (const u of publicUrls(actual, '/')) console.log(u)
