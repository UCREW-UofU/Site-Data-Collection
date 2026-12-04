import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useSiteExportStatus, useSites } from '@/app/queries'
import { useSettings } from '@/app/settings'
import { createSite, type SiteExportInfo } from '@/db/repo'
import type { Site } from '@/db/types'
import { formatDate } from '@/lib/format'
import { plural } from '@/lib/format'
import { Button, Card, EmptyState, TextField } from '@/ui/kit'
import { Page, TopBar } from '@/ui/nav'
import { Sheet } from '@/ui/Sheet'
import { PlusIcon, TagIcon } from '@/ui/icons'

export function SitesScreen() {
  const sites = useSites()
  const navigate = useNavigate()
  const { settings } = useSettings()
  const [creating, setCreating] = useState(false)
  const status = useSiteExportStatus()
  const isDone = (id: string) => status?.get(id)?.state === 'exported'
  const todo = (sites ?? []).filter((x) => !isDone(x.id))
  const done = (sites ?? []).filter((x) => isDone(x.id))

  return (
    <Page
      topBar={
        <TopBar
          title="Assessments"
          subtitle={settings.personName ? `You: ${settings.personName}` : undefined}
          back="/"
        />
      }
    >
      {!settings.personName && (
        <Card className="mb-3 p-3 text-sm">
          <p className="text-[var(--text-2)]">
            Add your name so your photos are attributed to you when the team merges.
          </p>
          <Button
            variant="primary"
            className="mt-2"
            onClick={() => navigate('/profile')}
          >
            Set my name
          </Button>
        </Card>
      )}

      <div className="mb-3 flex items-center justify-between">
        <h1 className="text-lg font-semibold">Your assessments</h1>
        <Button variant="primary" onClick={() => setCreating(true)}>
          <PlusIcon width={18} height={18} /> New site
        </Button>
      </div>

      {sites === undefined ? null : sites.length === 0 ? (
        <EmptyState icon={<TagIcon width={40} height={40} />} title="No sites yet">
          Create a site for the building you're assessing.
        </EmptyState>
      ) : (
        <>
          <SiteGroup
            title="To export"
            hint="Not sent to the lead yet, or changed since the last export"
            sites={todo}
            status={status}
          />
          <SiteGroup title="Exported" sites={done} status={status} />
        </>
      )}

      <CreateSiteSheet
        open={creating}
        onClose={() => setCreating(false)}
        onCreated={(id) => navigate(`/sites/${id}/dashboard`)}
      />
    </Page>
  )
}

function CreateSiteSheet({
  open,
  onClose,
  onCreated,
}: {
  open: boolean
  onClose: () => void
  onCreated: (siteId: string) => void
}) {
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [address, setAddress] = useState('')
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10))
  const [busy, setBusy] = useState(false)

  const reset = () => {
    setName('')
    setCode('')
    setAddress('')
    setDate(new Date().toISOString().slice(0, 10))
  }

  const submit = async () => {
    if (!name.trim() && !code.trim()) return
    setBusy(true)
    try {
      const site = await createSite({
        name,
        code: code.trim() || name.trim(),
        address,
        assessmentDate: date || null,
      })
      reset()
      onClose()
      onCreated(site.id)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="New site"
      footer={
        <Button
          variant="primary"
          size="lg"
          className="w-full"
          disabled={busy || (!name.trim() && !code.trim())}
          onClick={submit}
        >
          Create site
        </Button>
      }
    >
      <div className="flex flex-col gap-3">
        <TextField
          label="Building / site name"
          placeholder="Chemistry Building"
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoFocus
        />
        <TextField
          label="Site code"
          hint="Used for the export folder. Grant prefix + year + short name."
          placeholder="UU-2026-ChemBldg"
          value={code}
          onChange={(e) => setCode(e.target.value)}
        />
        <TextField
          label="Address (optional)"
          value={address}
          onChange={(e) => setAddress(e.target.value)}
        />
        <TextField
          label="Assessment date"
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
      </div>
    </Sheet>
  )
}

const STATUS_LABEL: Record<SiteExportInfo['state'], string> = {
  empty: 'No observations yet',
  never: 'Not exported yet',
  changed: 'Changes since last export',
  exported: 'Exported',
}

function SiteGroup({
  title,
  hint,
  sites,
  status,
}: {
  title: string
  hint?: string
  sites: Site[]
  status: Map<string, SiteExportInfo> | undefined
}) {
  if (sites.length === 0) return null
  return (
    <section className="mb-6">
      <h2 className="text-sm font-semibold text-[var(--text-2)]">{title}</h2>
      {hint && <p className="mb-2 text-xs text-[var(--text-3)]">{hint}</p>}
      <ul className="mt-2 flex flex-col gap-2">
        {sites.map((s) => {
          const info = status?.get(s.id)
          return (
            <li key={s.id}>
              <Link to={`/sites/${s.id}/dashboard`}>
                <Card className="p-3.5 transition hover:border-brand-400">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="truncate font-semibold text-[var(--text)]">
                      {s.name || s.code || 'Untitled site'}
                    </span>
                    <span className="shrink-0 text-xs text-[var(--text-3)]">
                      {formatDate(s.assessmentDate ?? s.createdAt)}
                    </span>
                  </div>
                  <div className="mt-0.5 truncate text-sm text-[var(--text-3)]">
                    {s.code}
                    {s.address ? ` · ${s.address}` : ''}
                  </div>
                  {info && (
                    <div
                      className={`mt-2 text-xs font-medium ${
                        info.state === 'never' || info.state === 'changed'
                          ? 'text-brand-500'
                          : 'text-[var(--text-3)]'
                      }`}
                    >
                      {STATUS_LABEL[info.state]}
                      {info.state === 'exported' && info.lastExportedAt
                        ? ` ${formatDate(info.lastExportedAt)}`
                        : ''}
                      {info.observationCount > 0 &&
                        ` · ${plural(info.observationCount, 'observation')}`}
                    </div>
                  )}
                </Card>
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
