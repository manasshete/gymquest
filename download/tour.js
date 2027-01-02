import release from '../android/release.json'

const version = document.querySelector('#version')
if (version) version.textContent = 'APK v' + release.versionName

// Reveal once as each section reaches the viewport. The default CSS state remains
// completely visible when this script, IntersectionObserver or motion is disabled.
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
if (!reducedMotion.matches && 'IntersectionObserver' in window) {
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue
      entry.target.classList.add('motion-enter')
      observer.unobserve(entry.target)
    }
  }, { threshold: 0.12 })
  document.querySelectorAll('.hero-copy, .hero-visual, .trust-strip, .section-heading, .feature, .preview-grid figure, .install-panel, .compatibility, .faq-list')
    .forEach(element => observer.observe(element))
  reducedMotion.addEventListener?.('change', event => {
    if (event.matches) observer.disconnect()
  })
}
