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

export function Avatar({ index }: { index: number }) {
  return <span className={'avatar avatar' + index} />
}
