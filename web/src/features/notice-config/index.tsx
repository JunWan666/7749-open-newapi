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
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Eye, EyeOff, Plus, Save, Trash2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { SectionPageLayout } from '@/components/layout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'

import { getNoticeConfig, saveNoticeConfig } from './api'
import type { NoticeBlock, NoticeConfigData, NoticeContact } from './api'
import { ContactAvatarUploader } from './components/contact-avatar-uploader'
import { NoticePreview } from './components/notice-preview'

function emptyBlock(): NoticeBlock {
  return { title: '', description: '', steps: [], footer: '', note: '' }
}

/** 账号受限 / 待审核 提示文案编辑（管理员） */
export function NoticeConfigPage() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [draft, setDraft] = useState<NoticeConfigData | null>(null)
  const [saving, setSaving] = useState(false)
  const [tab, setTab] = useState<'pending' | 'restricted'>('restricted')
  const [targetIndex, setTargetIndex] = useState(0)

  const { data, isLoading } = useQuery({
    queryKey: ['notice-config-admin'],
    queryFn: getNoticeConfig,
    staleTime: 0,
  })

  const config: NoticeConfigData | null = draft ?? data?.data ?? null
  const contacts = config?.contacts ?? []
  // 联系人被删掉后索引可能越界，渲染前收敛到合法范围
  const safeTargetIndex = Math.min(
    Math.max(targetIndex, 0),
    Math.max(contacts.length - 1, 0)
  )

  function patchBlock(key: 'pending' | 'restricted', patch: Partial<NoticeBlock>) {
    if (!config) {
      return
    }
    setDraft({
      ...config,
      [key]: { ...(config[key] ?? emptyBlock()), ...patch },
    })
  }

  function patchContact(index: number, patch: Partial<NoticeContact>) {
    if (!config) {
      return
    }
    const next = config.contacts.map((item, i) =>
      i === index ? { ...item, ...patch } : item
    )
    setDraft({ ...config, contacts: next })
  }

  function addContact() {
    if (!config || config.contacts.length >= 4) {
      return
    }
    setDraft({
      ...config,
      contacts: [...config.contacts, { name: '', role: '', avatar: '' }],
    })
  }

  function removeContact(index: number) {
    if (!config) {
      return
    }
    setDraft({
      ...config,
      contacts: config.contacts.filter((_, i) => i !== index),
    })
    setTargetIndex((prev) => {
      if (prev > index) {
        return prev - 1
      }
      if (prev === index) {
        return Math.max(index - 1, 0)
      }
      return prev
    })
  }

  async function handleSave() {
    if (!config || saving) {
      return
    }
    setSaving(true)
    try {
      const res = await saveNoticeConfig(config)
      if (res?.success) {
        toast.success(t('Saved'))
        await queryClient.invalidateQueries({
          queryKey: ['notice-config-admin'],
        })
        await queryClient.invalidateQueries({ queryKey: ['notice-config'] })
        setDraft(null)
      } else {
        toast.error(res?.message || t('Save failed'))
      }
    } catch {
      toast.error(t('Save failed'))
    } finally {
      setSaving(false)
    }
  }

  /** 左标签 + 右控件的紧凑一行（页面不滚动，字段必须省高度） */
  function fieldRow(label: string, control: ReactNode, stretch = false) {
    return (
      <div
        className={cn(
          'grid grid-cols-[72px_minmax(0,1fr)] gap-2',
          stretch ? 'items-start' : 'items-center'
        )}
      >
        <span
          className={cn(
            'text-muted-foreground text-xs',
            stretch && 'pt-1.5'
          )}
        >
          {label}
        </span>
        {control}
      </div>
    )
  }

  function blockForm(key: 'pending' | 'restricted') {
    const block = config?.[key] ?? emptyBlock()
    const textareaClass =
      'border-input bg-transparent focus-visible:ring-ring/50 w-full resize-none rounded-lg border px-2.5 py-1.5 text-xs outline-none focus-visible:ring-2'
    return (
      <div className='bg-card flex flex-col gap-2.5 rounded-xl border p-3 shadow-sm sm:p-4'>
        {fieldRow(
          t('Title'),
          <Input
            value={block.title}
            onChange={(event) => patchBlock(key, { title: event.target.value })}
            placeholder={t('Account restricted')}
            className='h-8 text-xs'
          />
        )}

        {fieldRow(
          t('Banner headline'),
          <textarea
            value={block.description}
            onChange={(event) =>
              patchBlock(key, { description: event.target.value })
            }
            rows={2}
            className={textareaClass}
            placeholder={t('Shown in the top banner and dialog')}
          />,
          true
        )}

        {fieldRow(
          t('Steps (one per line)'),
          <textarea
            value={block.steps.join('\n')}
            onChange={(event) =>
              patchBlock(key, {
                steps: event.target.value
                  .split('\n')
                  .map((line) => line.trim())
                  .filter(Boolean),
              })
            }
            rows={3}
            className={textareaClass}
          />,
          true
        )}

        {fieldRow(
          t('Footer line'),
          <Input
            value={block.footer}
            onChange={(event) => patchBlock(key, { footer: event.target.value })}
            className='h-8 text-xs'
          />
        )}

        {fieldRow(
          t('Extra note'),
          <Input
            value={block.note}
            onChange={(event) => patchBlock(key, { note: event.target.value })}
            placeholder={t('Optional')}
            className='h-8 text-xs'
          />
        )}
      </div>
    )
  }

  return (
    <SectionPageLayout fixedContent>
      <SectionPageLayout.Title>{t('Notice Copy')}</SectionPageLayout.Title>
      <SectionPageLayout.Actions>
        <Button
          size='sm'
          disabled={saving || !config}
          onClick={() => {
            void handleSave()
          }}
        >
          <Save className='mr-1.5 size-4' />
          {t('Save')}
        </Button>
      </SectionPageLayout.Actions>
      <SectionPageLayout.Content>
        <div className='grid h-full min-h-0 gap-4 overflow-y-auto xl:grid-cols-[minmax(0,1fr)_380px] xl:overflow-hidden'>
          <div className='flex min-w-0 flex-col gap-3 xl:min-h-0 xl:overflow-y-auto xl:pr-1'>
            {isLoading ? (
              <Skeleton className='h-80 w-full rounded-xl' />
            ) : (
              <>
                <Tabs
                  value={tab}
                  onValueChange={(value) =>
                    setTab(value as 'pending' | 'restricted')
                  }
                >
                  <div className='flex flex-wrap items-center gap-x-3 gap-y-1'>
                    <TabsList className='grid grid-cols-2'>
                      <TabsTrigger value='restricted'>
                        {t('Account restricted')}
                      </TabsTrigger>
                      <TabsTrigger value='pending'>
                        {t('Pending review')}
                      </TabsTrigger>
                    </TabsList>
                    <p className='text-muted-foreground text-xs'>
                      {t('Edits apply to the banner and dialog right after saving.')}
                    </p>
                  </div>
                  <TabsContent value='restricted' className='mt-2.5'>
                    {blockForm('restricted')}
                  </TabsContent>
                  <TabsContent value='pending' className='mt-2.5'>
                    {blockForm('pending')}
                  </TabsContent>
                </Tabs>

                <div className='bg-card flex flex-col gap-2 rounded-xl border p-3 shadow-sm'>
                  <div className='flex items-center justify-between'>
                    <span className='text-sm font-semibold'>
                      {t('Contacts shown in the dialog')}
                    </span>
                    <Button
                      size='sm'
                      variant='outline'
                      className='h-7'
                      disabled={contacts.length >= 4}
                      onClick={addContact}
                    >
                      <Plus className='mr-1 size-3.5' />
                      {t('Add')}
                    </Button>
                  </div>
                  <div className='flex flex-col gap-1.5'>
                    {contacts.map((contact, index) => (
                      <div
                        key={`${index}-${contact.name}-${contact.avatar}-${contact.role}`}
                        className={cn(
                          'flex flex-wrap items-center gap-1.5 rounded-lg border px-2 py-1.5',
                          contact.hidden && 'bg-muted/40'
                        )}
                      >
                        <button
                          type='button'
                          onClick={() => setTargetIndex(index)}
                          title={t('Use this contact for the next avatar upload')}
                          aria-label={t(
                            'Use this contact for the next avatar upload'
                          )}
                          className={cn(
                            'shrink-0 rounded-full',
                            index === safeTargetIndex && 'ring-primary/50 ring-2'
                          )}
                        >
                          {contact.avatar ? (
                            <img
                              src={contact.avatar}
                              alt={contact.name}
                              className='size-8 rounded-full border object-cover'
                            />
                          ) : (
                            <span className='bg-muted flex size-8 items-center justify-center rounded-full text-[11px]'>
                              {(contact.name || '?').slice(0, 1)}
                            </span>
                          )}
                        </button>
                        <Input
                          value={contact.name}
                          onChange={(event) =>
                            patchContact(index, { name: event.target.value })
                          }
                          placeholder={t('Name')}
                          className='h-7 w-24 text-xs'
                        />
                        <Input
                          value={contact.role}
                          onChange={(event) =>
                            patchContact(index, { role: event.target.value })
                          }
                          placeholder={t('Role')}
                          className='h-7 w-20 text-xs'
                        />
                        <Input
                          value={contact.avatar}
                          onChange={(event) =>
                            patchContact(index, { avatar: event.target.value })
                          }
                          placeholder='/api/contact-avatar/iz.jpg'
                          className='h-7 min-w-0 flex-1 text-xs'
                        />
                        {contact.hidden && (
                          <span className='bg-muted text-muted-foreground rounded px-1.5 py-0.5 text-[10px]'>
                            {t('Hidden from users')}
                          </span>
                        )}
                        <Button
                          size='sm'
                          variant='ghost'
                          className='size-7 p-0'
                          title={t(
                            contact.hidden
                              ? 'Show this contact'
                              : 'Hide this contact'
                          )}
                          aria-label={t(
                            contact.hidden
                              ? 'Show this contact'
                              : 'Hide this contact'
                          )}
                          onClick={() =>
                            patchContact(index, { hidden: !contact.hidden })
                          }
                        >
                          {contact.hidden ? (
                            <EyeOff className='text-muted-foreground size-3.5' />
                          ) : (
                            <Eye className='size-3.5' />
                          )}
                        </Button>
                        <Button
                          size='sm'
                          variant='ghost'
                          className='size-7 p-0'
                          onClick={() => removeContact(index)}
                        >
                          <Trash2 className='size-3.5' />
                        </Button>
                      </div>
                    ))}
                  </div>
                  <p className='text-muted-foreground text-[11px]'>
                    {t(
                      'Hidden contacts stay in the config but are not shown to users. Avatar can be a URL or uploaded on the right.'
                    )}
                  </p>
                </div>
              </>
            )}
          </div>

          <div className='flex flex-col gap-3 xl:min-h-0 xl:overflow-y-auto xl:pr-1'>
            {!isLoading && config && (
              <>
                <NoticePreview
                  block={config[tab] ?? emptyBlock()}
                  contacts={contacts}
                  selectedIndex={safeTargetIndex}
                  onSelectContact={setTargetIndex}
                />
                <ContactAvatarUploader
                  contacts={contacts}
                  targetIndex={safeTargetIndex}
                  onTargetChange={setTargetIndex}
                  onUploaded={(index, url) =>
                    patchContact(index, { avatar: url })
                  }
                />
              </>
            )}
          </div>
        </div>
      </SectionPageLayout.Content>
    </SectionPageLayout>
  )
}
