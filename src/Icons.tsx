import { Droplet, Drumstick, Moon, Star, Flame, Target } from 'lucide-react'

const habitIcons = {
  water: Droplet,
  protein: Drumstick,
  moon: Moon,
  star: Star,
  flame: Flame,
  target: Target,
}

export function HabitIcon({ id }: { id: string }) {
  const Icon = habitIcons[id as keyof typeof habitIcons] ?? Star
  return (
    <span className={'habitIcon ' + id}>
      <Icon aria-hidden="true" />
    </span>
  )
}

export function Avatar({ index, name, photo }: { index: number; name: string; photo?: string }) {
  const words = name.trim().split(/\s+/)
  const initials = [words[0], words.length > 1 ? words.at(-1) : '']
    .map((word) => Array.from(word ?? '')[0] ?? '')
    .join('')
    .toUpperCase()
  return (
    <span className={'avatar avatar' + index} aria-hidden="true">
      {photo ? <img src={photo} alt="" /> : initials || '?'}
    </span>
  )
}
