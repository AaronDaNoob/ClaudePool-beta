import http from 'node:http'
import { listTabs, findBrowser } from '../electron/bridge/chrome.js'

async function diagnose() {
  console.log('=== ClaudePool Diagnostics ===')
  const browser = findBrowser()
  console.log('Browser found:', browser || 'NONE')

  const ports = [9222, 9223, 9224, 9225, 9226, 9227, 9228, 9229]
  let foundAny = false

  for (const port of ports) {
    const tabs = await listTabs(port)
    if (tabs.length > 0) {
      foundAny = true
      console.log(`\nPort ${port}:`)
      for (const t of tabs) {
        console.log(`  - Tab ID: ${t.id}`)
        console.log(`    Title: ${t.title}`)
        console.log(`    URL: ${t.url}`)
      }
    }
  }

  if (!foundAny) {
    console.log('\nNo active claude.ai tabs found on ports 9222-9229.')
    console.log('Please ensure Chrome/Edge is running with --remote-debugging-port=9222 and logged into claude.ai')
  }
}

diagnose()
