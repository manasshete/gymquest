import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'

const apk = readFileSync('GymQuest.apk')
const sha256 = createHash('sha256').update(apk).digest('hex')
const metadata = 'android/release.json'
if (process.argv.includes('--signed')) {
  const output = JSON.parse(readFileSync('android/build/outputs/apk/release/output-metadata.json', 'utf8'))
  const { versionName, versionCode } = output.elements[0]
  writeFileSync(metadata, JSON.stringify({ versionName, versionCode, sha256 }, null, 2) + '\n')
}
if (existsSync(metadata)) {
  const release = JSON.parse(readFileSync(metadata, 'utf8'))
  if (release.sha256 !== sha256) throw Error('APK does not match the signed release metadata')
  copyFileSync(metadata, 'dist/android.json')
  copyFileSync('GymQuest.apk', 'dist/GymQuest.apk')
}
