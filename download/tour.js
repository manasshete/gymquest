import release from '../android/release.json'

const gallery = document.querySelector('#gallery')
const phones = [...gallery.querySelectorAll('.phone')]
const play = document.querySelector('#play')
let current = 0
let timer

document.querySelector('#size').textContent = 'v' + release.versionName

function stop() {
  clearInterval(timer)
  timer = undefined
  play.querySelector('b').textContent = 'Play tour'
  play.querySelector('path').setAttribute('d', 'M7 4v16l13-8Z')
}

function show(index, manual = true) {
  if (manual) stop()
  current = (index + phones.length) % phones.length
  phones.forEach((phone, i) => {
    const slot = (i - current + phones.length) % phones.length
    phone.className = 'phone ' + ['center', 'right', 'left'][slot]
    phone.setAttribute('aria-pressed', String(slot === 0))
  })
  gallery.querySelector('strong').textContent = phones[current].dataset.name
}

play.onclick = () => {
  if (timer) return stop()
  play.querySelector('b').textContent = 'Pause tour'
  play.querySelector('path').setAttribute('d', 'M6 4h4v16H6zM14 4h4v16h-4z')
  gallery.scrollIntoView({block: 'nearest'})
  show(current + 1, false)
  timer = setInterval(() => show(current + 1, false), 3600)
}
document.addEventListener('visibilitychange', () => { if (document.hidden) stop() })
document.querySelector('#prev').onclick = () => show(current - 1)
document.querySelector('#next').onclick = () => show(current + 1)
gallery.onkeydown = event => {
  if (event.key === 'ArrowRight') show(current + 1)
  if (event.key === 'ArrowLeft') show(current - 1)
}
phones.forEach((phone, index) => {
  phone.onclick = () => show(index === current ? current + 1 : index)
})

const stage = gallery.querySelector('.stage')
let start
stage.onpointerdown = event => { start = event.clientX }
stage.onpointercancel = () => { start = undefined }
stage.onpointerup = event => {
  if (start === undefined) return
  const distance = event.clientX - start
  start = undefined
  if (Math.abs(distance) < 35) return
  show(current + (distance < 0 ? 1 : -1))
  // Ignore the synthesized click immediately following a swipe.
  const suppress = event => event.stopPropagation()
  stage.addEventListener('click', suppress, {capture: true, once: true})
  setTimeout(() => stage.removeEventListener('click', suppress, true), 250)
}
