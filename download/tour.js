import release from '../android/release.json'

const version = document.querySelector('#version')
if (version) version.textContent = 'APK v' + release.versionName
