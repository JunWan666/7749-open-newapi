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
import { useTranslation } from 'react-i18next'

import { cn } from '@/lib/utils'

import type { NoticeBlock, NoticeContact } from '../api'

type NoticePreviewProps = {
  block: NoticeBlock
  contacts: NoticeContact[]
  selectedIndex: number
  onSelectContact: (index: number) => void
}

/**
 * 弹窗预览：结构对齐用户端的账户状态弹窗。
 * 点击联系人卡片可把它设为头像上传目标。
 */
export function NoticePreview(props: NoticePreviewProps) {
  const { t } = useTranslation()
  const block = props.block
  // 预览只呈现用户真正看到的内容：隐藏的联系人不显示，只提示个数
  const visibleContacts = props.contacts
    .map((contact, index) => ({ contact, index }))
    .filter((item) => !item.contact.hidden)
  const hiddenCount = props.contacts.length - visibleContacts.length

  return (
    <div className='bg-card flex flex-col gap-2 rounded-xl border p-3 shadow-sm'>
      <div className='flex flex-wrap items-center justify-between gap-1'>
        <span className='text-sm font-semibold'>{t('Dialog preview')}</span>
        <span className='text-muted-foreground text-[11px]'>
          {t('Click a contact to target it')}
        </span>
      </div>

      <div className='bg-background flex flex-col gap-2 rounded-lg border p-2.5'>
        <div className='text-sm font-semibold'>
          {block.title || t('Account restricted')}
        </div>

        {block.description && (
          <p className='text-muted-foreground text-xs leading-relaxed'>
            {block.description}
          </p>
        )}

        <div className='flex flex-col items-center gap-1'>
          <img
            src='/api/group-qrcode'
            alt={t('WeChat Group QR Code')}
            className='size-20 rounded-md border bg-white object-contain p-1'
            onError={(event) => {
              event.currentTarget.style.visibility = 'hidden'
            }}
          />
          <span className='text-muted-foreground text-[10px]'>
            {t('Scan to join our WeChat group')}
          </span>
        </div>

        <div className='bg-muted flex items-center justify-between gap-2 rounded-md px-2 py-1'>
          <span className='text-muted-foreground text-[10px]'>
            {t('Your username')}
          </span>
          <span className='font-mono text-[11px] font-medium'>your-name</span>
        </div>

        {visibleContacts.length > 0 && (
          <div className='flex flex-col gap-1.5'>
            <span className='text-[11px] font-medium'>
              {t('Contact these people in the group')}
            </span>
            <div className='grid grid-cols-2 gap-1.5'>
              {props.contacts.map((contact, index) => {
                if (contact.hidden) {
                  return null
                }
                const selected = index === props.selectedIndex
                return (
                  <button
                    type='button'
                    key={`${contact.name}-${contact.avatar}-${index}`}
                    onClick={() => props.onSelectContact(index)}
                    aria-pressed={selected}
                    className={cn(
                      'flex items-center gap-1.5 rounded-md border px-2 py-1.5 text-left transition-colors',
                      selected
                        ? 'border-primary bg-primary/5 ring-primary/40 ring-1'
                        : 'hover:bg-muted/60'
                    )}
                  >
                    {contact.avatar ? (
                      <img
                        src={contact.avatar}
                        alt={contact.name}
                        className='size-7 shrink-0 rounded-full border object-cover'
                        onError={(event) => {
                          event.currentTarget.style.visibility = 'hidden'
                        }}
                      />
                    ) : (
                      <span className='bg-muted flex size-7 shrink-0 items-center justify-center rounded-full text-[10px]'>
                        {(contact.name || '?').slice(0, 1)}
                      </span>
                    )}
                    <div className='min-w-0'>
                      <div className='truncate text-[11px] font-semibold'>
                        {contact.name || t('Name')}
                      </div>
                      <div className='text-muted-foreground truncate text-[10px]'>
                        {contact.role || '-'}
                      </div>
                    </div>
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {hiddenCount > 0 && (
          <p className='text-muted-foreground text-[10px]'>
            {t('{{count}} contact(s) hidden from users', { count: hiddenCount })}
          </p>
        )}

        {block.steps.length > 0 && (
          <div className='flex flex-col gap-1'>
            <span className='text-[11px] font-medium'>
              {t('How to get approved')}
            </span>
            <ol className='text-muted-foreground flex list-decimal flex-col gap-0.5 pl-4 text-[10px] leading-snug'>
              {block.steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          </div>
        )}

        {block.footer && (
          <p className='text-[11px] font-medium'>{block.footer}</p>
        )}
        {block.note && (
          <p className='text-muted-foreground text-[11px]'>{block.note}</p>
        )}
      </div>
    </div>
  )
}
