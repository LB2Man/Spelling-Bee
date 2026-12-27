// Starts the Firestore emulator with this repository's rules. It never talks to the real project. The emulator
// is one Java file from Google, downloaded once.
import { spawn } from 'node:child_process'
import { createWriteStream, existsSync, renameSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pipeline } from 'node:stream/promises'
import config from '../../src/data/firebase.json' with { type: 'json' }

const jar = 'cloud-firestore-emulator-v1.19.8.jar', path = join(tmpdir(), jar)
export const port = 8089
export const root = 'http://127.0.0.1:' + port + '/v1/projects/' + config.projectId + '/databases/(default)/documents'
export const ownerUid = config.ownerUid
export async function start() {
  if (!existsSync(path)) {
    const response = await fetch('https://storage.googleapis.com/firebase-preview-drop/emulator/' + jar)
    if (!response.ok) throw Error('The emulator could not be downloaded: ' + response.status)
    await pipeline(response.body, createWriteStream(path + '.part'))
    renameSync(path + '.part', path)
  }
  const child = spawn('java', ['-jar', path, '--host', '127.0.0.1', '--port', String(port), '--rules', 'firestore.rules'], { stdio: ['ignore', 'pipe', 'pipe'] })
  let log = ''
  child.stdout.on('data', (d) => (log += d))
  child.stderr.on('data', (d) => (log += d))
  for (let tries = 0; ; tries++) {
    if (await fetch('http://127.0.0.1:' + port).then(() => true, () => false)) break
    if (tries > 100 || child.exitCode !== null) throw Error('The emulator did not start.\n' + log)
    await new Promise((r) => setTimeout(r, 200))
  }
  return { stop: () => child.kill(), log: () => log }
}
export const clear = () => fetch('http://127.0.0.1:' + port + '/emulator/v1/projects/' + config.projectId + '/databases/(default)/documents', { method: 'DELETE' })
/** The emulator accepts unsigned tokens. The real service never does. */
export function token(uid, claims = {}) {
  const part = (o) => Buffer.from(JSON.stringify(o)).toString('base64url'), now = Math.floor(Date.now() / 1000)
  return part({ alg: 'none', typ: 'JWT' }) + '.' + part({ iss: 'https://securetoken.google.com/' + config.projectId, aud: config.projectId, sub: uid, user_id: uid, iat: now, exp: now + 3600, auth_time: now, email: uid + '@example.com', email_verified: true, firebase: { sign_in_provider: 'password', identities: {} }, ...claims }) + '.'
}
