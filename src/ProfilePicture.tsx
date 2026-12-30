import { useRef, useState } from 'react'
import { Camera, Trash2 } from 'lucide-react'
import { Avatar } from './Icons'

// Create a small JPEG without retaining the original metadata.
async function profilePhoto(file: File) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('Choose a JPG, PNG or WebP image.')
  }
  if (file.size > 15 * 1024 * 1024) throw new Error('Choose a photo smaller than 15 MB.')
  const url = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('Could not read this picture.'))
    reader.readAsDataURL(file)
  })
  const image = new Image()
  image.src = url
  await image.decode()
  const size = Math.min(image.naturalWidth, image.naturalHeight)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = Math.min(size, 256)
  const context = canvas.getContext('2d')
  if (!context || !size) throw new Error('Could not read this picture.')
  context.fillStyle = '#ffffff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(
    image,
    (image.naturalWidth - size) / 2,
    (image.naturalHeight - size) / 2,
    size,
    size,
    0,
    0,
    canvas.width,
    canvas.height,
  )
  return canvas.toDataURL('image/jpeg', 0.8)
}

type Props = {
  name: string
  avatar: number
  photo?: string
  setAvatar: (index: number) => void
  setPhoto: (photo?: string) => void
  busy: boolean
  setBusy: (busy: boolean) => void
}

export function ProfilePicture({ name, avatar, photo, setAvatar, setPhoto, busy, setBusy }: Props) {
  const input = useRef<HTMLInputElement>(null)
  const [error, setError] = useState('')

  async function select(file: File) {
    setError('')
    setBusy(true)
    try {
      setPhoto(await profilePhoto(file))
    } catch (error) {
      setError(
        error instanceof Error && !(error instanceof DOMException)
          ? error.message
          : 'Unable to open this picture. Choose another image.',
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="pictureEditor">
      <div className="picturePreview">
        <Avatar name={name} index={avatar} photo={photo} />
        <div>
          <input
            ref={input}
            type="file"
            hidden
            accept="image/jpeg,image/png,image/webp"
            aria-label="Profile picture file"
            onChange={(event) => {
              const file = event.currentTarget.files?.[0]
              event.currentTarget.value = ''
              if (file) void select(file)
            }}
          />
          <button
            type="button"
            className="secondary"
            disabled={busy}
            onClick={() => input.current?.click()}
          >
            <Camera />
            {busy ? 'Loading…' : photo ? 'Change photo' : 'Choose photo'}
          </button>
          {photo && (
            <button
              type="button"
              className="textBtn"
              disabled={busy}
              onClick={() => {
                setError('')
                setPhoto(undefined)
              }}
            >
              <Trash2 />
              Remove photo
            </button>
          )}
        </div>
      </div>
      {error && <p role="alert">{error}</p>}
      {!photo && (
        <div className="avatars" role="group" aria-label="Initials color">
          {['Violet', 'Orange', 'Blue', 'Green'].map((color, index) => (
            <button
              key={color}
              type="button"
              aria-label={color}
              aria-pressed={index === avatar}
              onClick={() => setAvatar(index)}
            >
              <Avatar index={index} name={name} />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
