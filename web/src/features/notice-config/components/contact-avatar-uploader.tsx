/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
import { ImagePlus, Loader2 } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { cn } from '@/lib/utils'

import { uploadContactAvatar } from '../api'
import type { NoticeContact } from '../api'

type ContactAvatarUploaderProps = {
  contacts: NoticeContact[]
  targetIndex: number
  onTargetChange: (index: number) => void
  onUploaded: (index: number, url: string) => void
}

/**
 * 联系人头像上传：支持点击 / 拖拽 / Ctrl+V，上传前先选好给哪位联系人用。
 * 上传成功后只改动本地草稿，点保存才会写入配置。
 */
export function ContactAvatarUploader(props: ContactAvatarUploaderProps) {
  const { t } = useTranslation()
  const inputRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [dragOver, setDragOver] = useState(false)

  const contacts = props.contacts
  const targetIndex = props.targetIndex
  const target = contacts[targetIndex]

  const handleFile = useCallback(
    async (file: File) => {
      if (!target) {
        toast.error(t('Add a contact first, then upload its avatar'))
        return
      }
      if (!file.type.startsWith('image/')) {
        toast.error(t('Please choose an image file'))
        return
      }
      if (file.size > 2 * 1024 * 1024) {
        toast.error(t('Image must be under 2MB'))
        return
      }
      setBusy(true)
      try {
        const slot = target.name.trim() || `c${targetIndex}`
        const res = await uploadContactAvatar(file, slot, target.avatar)
        const url = res?.data?.url
        if (res?.success && url) {
          props.onUploaded(targetIndex, url)
          toast.success(
            t('Avatar replaced for {{name}}. Remember to save.', {
              name: target.name.trim() || t('this contact'),
            })
          )
        } else {
          toast.error(res?.message || t('Upload failed'))
        }
      } catch {
        toast.error(t('Upload failed'))
      } finally {
        setBusy(false)
      }
    },
    [props, t, target, targetIndex]
  )

  // Ctrl+V 直接粘贴截图上传
  useEffect(() => {
    function handlePaste(event: ClipboardEvent) {
      const items = [...(event.clipboardData?.items ?? [])]
      const imageItem = items.find((item) => item.type.startsWith('image/'))
      if (!imageItem) {
        return
      }
      const file = imageItem.getAsFile()
      if (file) {
        event.preventDefault()
        void handleFile(file)
      }
    }
    window.addEventListener('paste', handlePaste)
    return () => window.removeEventListener('paste', handlePaste)
  }, [handleFile])

  return (
    <div className='bg-card flex flex-col gap-2.5 rounded-xl border p-3 shadow-sm'>
      <span className='text-sm font-semibold'>{t('Contact avatars')}</span>

      <div className='flex items-center gap-2'>
        <span className='text-muted-foreground shrink-0 text-xs'>
          {t('Apply to')}
        </span>
        <NativeSelect
          size='sm'
          className='min-w-0 flex-1'
          value={String(targetIndex)}
          disabled={contacts.length === 0 || busy}
          onChange={(event) => props.onTargetChange(Number(event.target.value))}
        >
          {contacts.length === 0 ? (
            <NativeSelectOption value='0'>
              {t('No contacts yet')}
            </NativeSelectOption>
          ) : (
            contacts.map((contact, index) => (
              <NativeSelectOption
                key={`${contact.name}-${index}`}
                value={String(index)}
              >
                {contact.name.trim() || `${t('Contact')} ${index + 1}`}
                {contact.role ? ` · ${contact.role}` : ''}
              </NativeSelectOption>
            ))
          )}
        </NativeSelect>
        {target?.avatar ? (
          <img
            src={target.avatar}
            alt={target.name}
            className='size-7 shrink-0 rounded-full border object-cover'
            onError={(event) => {
              event.currentTarget.style.visibility = 'hidden'
            }}
          />
        ) : (
          <span className='bg-muted flex size-7 shrink-0 items-center justify-center rounded-full text-[10px]'>
            {(target?.name || '?').slice(0, 1)}
          </span>
        )}
      </div>

      <input
        ref={inputRef}
        type='file'
        accept='image/png,image/jpeg,image/webp'
        className='hidden'
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (file) {
            void handleFile(file)
          }
        }}
      />

      <div
        role='button'
        tabIndex={0}
        aria-label={t('Avatar upload area')}
        aria-disabled={busy || !target}
        onClick={() => {
          if (!busy && target) {
            inputRef.current?.click()
          }
        }}
        onKeyDown={(event) => {
          if ((event.key === 'Enter' || event.key === ' ') && target) {
            event.preventDefault()
            inputRef.current?.click()
          }
        }}
        onDragOver={(event) => {
          event.preventDefault()
          setDragOver(true)
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(event) => {
          event.preventDefault()
          setDragOver(false)
          const file = event.dataTransfer.files?.[0]
          if (file) {
            void handleFile(file)
          }
        }}
        className={cn(
          'flex flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed px-3 py-3.5 text-center transition-colors',
          !target && 'cursor-not-allowed opacity-60',
          dragOver
            ? 'border-primary bg-primary/5'
            : 'border-muted-foreground/25 hover:border-primary/60 hover:bg-muted/40'
        )}
      >
        {busy ? (
          <Loader2 className='text-muted-foreground size-5 animate-spin' />
        ) : (
          <ImagePlus
            className={cn(
              'size-5',
              dragOver ? 'text-primary' : 'text-muted-foreground'
            )}
          />
        )}
        <p className='text-xs font-medium'>
          {busy
            ? t('Uploading...')
            : t('Drop an image here, or click to choose')}
        </p>
        <p className='text-muted-foreground text-[11px]'>
          {t('You can also paste with Ctrl+V')} ·{' '}
          {t('PNG / JPG / WebP, up to 2MB.')}
        </p>
      </div>

      <p className='text-muted-foreground text-[11px]'>
        {t(
          'The avatar is replaced in the draft only — click Save so the users see it.'
        )}
      </p>
    </div>
  )
}
