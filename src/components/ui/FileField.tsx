import { useState } from 'react'
import { FileTrigger } from 'react-aria-components'
import { Button } from './Button'
import { Icon } from './Icon'

export function FileField({
  label,
  accept,
  onChange,
  onFiles,
}: {
  label: string
  accept?: string[]
  onChange?: (names: string[]) => void
  onFiles?: (files: File[]) => void
}) {
  const [names, setNames] = useState<string[]>([])
  return (
    <div className="flex flex-col gap-1.5 font-sans">
      <span className="text-14 leading-[20px] font-medium text-ink">{label}</span>
      <div className="flex items-center gap-3 min-w-0 py-2 px-2 rounded-lg border border-dashed border-gray-300 bg-gray-25">
        <FileTrigger
          acceptedFileTypes={accept}
          onSelect={(files) => {
            const picked = files ? Array.from(files) : []
            const list = picked.map((f) => f.name)
            setNames(list)
            onChange?.(list)
            onFiles?.(picked)
          }}
        >
          <Button variant="secondary" size="sm" icon={<Icon name="upload" size={16} />} aria-label={`${label}: choose file`}>
            Choose file
          </Button>
        </FileTrigger>
        <span className="min-w-0 overflow-hidden text-ellipsis whitespace-nowrap text-14 text-gray-700">
          {names.length ? names.join(', ') : 'No file chosen'}
        </span>
      </div>
    </div>
  )
}
