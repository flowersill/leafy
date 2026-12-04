import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'e2e',
  timeout: 30000,
  use: { baseURL: 'http://127.0.0.1:18765' },
  webServer: {
    command: 'LEAFY_STATE_DIR=.leafy-test LEAFY_FILES_DIR=.files-test LEAFY_PORT=18765 node dist/cli.js --serve',
    url: 'http://127.0.0.1:18765/api/health',
    reuseExistingServer: false,
  },
})
