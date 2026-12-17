import { useEffect, useRef, useState } from 'react'
import { MAX_PHOTOS } from '../domain/ncr'
import { Field } from './Field'

export interface PhotoItem {
  id: string
  dataUrl: string
}

interface PhotoPickerProps {
  photos: PhotoItem[]
  onAdd: (files: File[]) => void
  onRemove: (id: string) => void
  busy?: boolean
  error?: string
}

/** แนบรูปจากกล้องหรือคลังภาพ ไม่เกิน MAX_PHOTOS รูป */
export function PhotoPicker({ photos, onAdd, onRemove, busy, error }: PhotoPickerProps) {
  const [viewing, setViewing] = useState<PhotoItem | null>(null)
  const room = MAX_PHOTOS - photos.length
  return (
    <Field label="รูป" optional hint={`ไม่เกิน ${MAX_PHOTOS} รูป`} error={error}>
      <div className="photos">
        {photos.map((p, i) => (
          <figure className="photo" key={p.id}>
            <button type="button" className="photo-open" onClick={() => setViewing(p)} aria-label={`ดูรูปที่ ${i + 1}`}>
              <img src={p.dataUrl} alt="" />
            </button>
            <button type="button" className="photo-remove" aria-label={`เอารูปที่ ${i + 1} ออก`} onClick={() => onRemove(p.id)}>
              ×
            </button>
          </figure>
        ))}
        {room > 0 && (
          <label className="button photo-add" data-busy={busy || undefined}>
            <input
              type="file"
              accept="image/*"
              multiple
              className="sr-only"
              disabled={busy}
              onChange={(e) => {
                const files = [...(e.target.files ?? [])].slice(0, room)
                e.target.value = ''
                if (files.length) onAdd(files)
              }}
            />
            {busy ? 'กำลังย่อรูป…' : 'ถ่ายรูป / เลือกรูป'}
          </label>
        )}
      </div>
      {viewing && <PhotoViewer photo={viewing} onClose={() => setViewing(null)} />}
    </Field>
  )
}

/** รูปของ NCR ที่บันทึกแล้ว กดเพื่อดูเต็มจอ */
export function PhotoGallery({ photos }: { photos: PhotoItem[] }) {
  const [viewing, setViewing] = useState<PhotoItem | null>(null)
  if (!photos.length) return null
  return (
    <div className="photos">
      {photos.map((p, i) => (
        <figure className="photo" key={p.id}>
          <button type="button" className="photo-open" onClick={() => setViewing(p)} aria-label={`ดูรูปที่ ${i + 1}`}>
            <img src={p.dataUrl} alt="" />
          </button>
        </figure>
      ))}
      {viewing && <PhotoViewer photo={viewing} onClose={() => setViewing(null)} />}
    </div>
  )
}

function PhotoViewer({ photo, onClose }: { photo: PhotoItem; onClose: () => void }) {
  const close = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    close.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="viewer" role="dialog" aria-modal="true" aria-label="ดูรูป" onClick={onClose}>
      <img src={photo.dataUrl} alt="รูปของเสีย" onClick={(e) => e.stopPropagation()} />
      <button ref={close} type="button" className="viewer-close" onClick={onClose}>
        ปิด
      </button>
    </div>
  )
}
