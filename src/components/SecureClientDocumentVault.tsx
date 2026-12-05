'use client'

import React, { useState, useEffect, useRef } from 'react'
import {
  Lock,
  Unlock,
  Upload,
  FileText,
  Eye,
  Download,
  Trash2,
  Loader2,
  Plus,
  Search,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
} from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { Select } from '@/components/ui/Select'
import {
  VAULT_DOCUMENT_CATEGORIES,
  type VaultDocumentCategory,
} from '@/lib/security/vault'
import type { ClientDocumentItem } from '@/lib/db/client-documents'

interface SecureClientDocumentVaultProps {
  clientId: string
  clientName: string
}

export interface StagedUploadFile {
  id: string
  file: File
  category: VaultDocumentCategory
  description: string
  status: 'idle' | 'uploading' | 'success' | 'error'
  errorMessage?: string
}

function deduplicateVaultDocs(items: ClientDocumentItem[]): ClientDocumentItem[] {
  const seen = new Set<string>()
  const result: ClientDocumentItem[] = []
  for (const item of items) {
    const key = item.storage_path ? item.storage_path.trim() : item.id
    if (!seen.has(key)) {
      seen.add(key)
      result.push(item)
    }
  }
  return result
}

export function SecureClientDocumentVault({
  clientId,
  clientName,
}: SecureClientDocumentVaultProps) {
  const [loadingStatus, setLoadingStatus] = useState(true)
  const [isConfigured, setIsConfigured] = useState(true)
  const [isLocked, setIsLocked] = useState(true)
  const [, setLockedUntil] = useState<string | null>(null)
  const [, setFailedAttempts] = useState(0)

  // Password & Unlock state
  const [passwordInput, setPasswordInput] = useState('')
  const [unlockLoading, setUnlockLoading] = useState(false)
  const [unlockError, setUnlockError] = useState<string | null>(null)
  const [sessionToken, setSessionToken] = useState<string | null>(null)

  // Documents state
  const [documents, setDocuments] = useState<ClientDocumentItem[]>([])
  const [docsLoading, setDocsLoading] = useState(false)
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL')
  const [searchQuery, setSearchQuery] = useState('')

  // Multi-file upload modal state
  const [uploadModalOpen, setUploadModalOpen] = useState(false)
  const [stagedFiles, setStagedFiles] = useState<StagedUploadFile[]>([])
  const [uploadCategory, setUploadCategory] = useState<VaultDocumentCategory>('BULETIN')
  const [isUploading, setIsUploading] = useState(false)

  // Delete confirmation modal
  const [deleteDoc, setDeleteDoc] = useState<ClientDocumentItem | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)

  const fileInputRef = useRef<HTMLInputElement>(null)

  // 1. Fetch Vault Status
  useEffect(() => {
    let ignore = false
    async function loadStatus() {
      try {
        const res = await fetch(`/api/clients/${clientId}/vault/status`)
        if (res.ok && !ignore) {
          const data = await res.json()
          setIsConfigured(data.isConfigured)
          setIsLocked(data.isLocked)
          setLockedUntil(data.lockedUntil)
          setFailedAttempts(data.failedAttempts || 0)
        }
      } catch (err) {
        console.error('Failed to load vault status:', err)
      } finally {
        if (!ignore) setLoadingStatus(false)
      }
    }
    loadStatus()
    return () => {
      ignore = true
    }
  }, [clientId])

  // 2. Fetch Documents when unlocked
  const refreshDocuments = React.useCallback(async () => {
    try {
      setDocsLoading(true)
      const res = await fetch(`/api/clients/${clientId}/documents`, {
        headers: sessionToken ? { 'x-vault-session': sessionToken } : {},
      })
      if (res.ok) {
        const data = await res.json()
        setDocuments(deduplicateVaultDocs(data || []))
      }
    } catch (err) {
      console.error('Failed to load documents:', err)
    } finally {
      setDocsLoading(false)
    }
  }, [clientId, sessionToken])

  useEffect(() => {
    if (isLocked || !isConfigured) return
    let ignore = false
    async function loadInitialDocs() {
      try {
        const res = await fetch(`/api/clients/${clientId}/documents`, {
          headers: sessionToken ? { 'x-vault-session': sessionToken } : {},
        })
        if (res.ok && !ignore) {
          const data = await res.json()
          setDocuments(deduplicateVaultDocs(data || []))
        }
      } catch (err) {
        console.error('Failed to load documents:', err)
      } finally {
        if (!ignore) setDocsLoading(false)
      }
    }
    loadInitialDocs()
    return () => {
      ignore = true
    }
  }, [clientId, isLocked, isConfigured, sessionToken])

  // Handle Unlock
  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!passwordInput.trim() || unlockLoading) return

    setUnlockLoading(true)
    setUnlockError(null)

    try {
      const res = await fetch(`/api/clients/${clientId}/vault/unlock`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: passwordInput.trim() }),
      })

      const data = await res.json()

      if (res.ok && data.success) {
        setSessionToken(data.sessionToken)
        setIsLocked(false)
        setPasswordInput('')
      } else {
        setUnlockError(data.error || 'Parolă incorectă.')
        if (data.lockedUntil) {
          setLockedUntil(data.lockedUntil)
        }
      }
    } catch {
      setUnlockError('Eroare de conexiune la deblocarea vault-ului.')
    } finally {
      setUnlockLoading(false)
    }
  }

  // Handle Lock
  const handleLockVault = async () => {
    try {
      await fetch(`/api/clients/${clientId}/vault/lock`, { method: 'POST' })
    } catch {
      // Ignore
    }
    setSessionToken(null)
    setIsLocked(true)
    setPasswordInput('')
    setUnlockError(null)
    setDocuments([])
  }

  // Handle Multi-file Selection
  const handleFilesSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files
    if (!fileList || fileList.length === 0) return

    const newItems: StagedUploadFile[] = []
    const existingSignatures = new Set(
      stagedFiles.map((s) => `${s.file.name}_${s.file.size}_${s.file.lastModified}`)
    )

    for (let i = 0; i < fileList.length; i++) {
      const f = fileList[i]
      const sig = `${f.name}_${f.size}_${f.lastModified}`
      if (existingSignatures.has(sig)) continue
      existingSignatures.add(sig)

      const isTooLarge = f.size > 50 * 1024 * 1024

      newItems.push({
        id: `stage-${Date.now()}-${Math.random().toString(36).substring(2, 7)}-${i}`,
        file: f,
        category: uploadCategory,
        description: '',
        status: isTooLarge ? 'error' : 'idle',
        errorMessage: isTooLarge ? 'Fișierul depășește limita de 50MB.' : undefined,
      })
    }

    setStagedFiles((prev) => [...prev, ...newItems])
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  const handleRemoveStagedFile = (id: string) => {
    if (isUploading) return
    setStagedFiles((prev) => prev.filter((item) => item.id !== id))
  }

  const handleApplyCategoryToAll = (newCat: VaultDocumentCategory) => {
    setStagedFiles((prev) =>
      prev.map((item) => (item.status === 'idle' ? { ...item, category: newCat } : item))
    )
  }

  const handleUpdateStagedCategory = (id: string, cat: VaultDocumentCategory) => {
    setStagedFiles((prev) =>
      prev.map((item) => (item.id === id ? { ...item, category: cat } : item))
    )
  }

  const handleUpdateStagedDescription = (id: string, desc: string) => {
    setStagedFiles((prev) =>
      prev.map((item) => (item.id === id ? { ...item, description: desc } : item))
    )
  }

  // Handle Batch Upload Execution
  const handleBatchUpload = async (retryFailedOnly: boolean = false) => {
    if (isUploading) return

    const targets = stagedFiles.filter((f) =>
      retryFailedOnly ? f.status === 'error' : f.status === 'idle' || f.status === 'error'
    )

    if (targets.length === 0) return

    setIsUploading(true)
    let uploadedCount = 0

    for (const item of targets) {
      setStagedFiles((prev) =>
        prev.map((s) => (s.id === item.id ? { ...s, status: 'uploading', errorMessage: undefined } : s))
      )

      try {
        const formData = new FormData()
        formData.append('file', item.file)
        formData.append('category', item.category)
        if (item.description.trim()) {
          formData.append('description', item.description.trim())
        }

        const res = await fetch(`/api/clients/${clientId}/documents`, {
          method: 'POST',
          headers: sessionToken ? { 'x-vault-session': sessionToken } : {},
          body: formData,
        })

        const data = await res.json()

        if (!res.ok || !data.success) {
          throw new Error(data.error || 'Eroare la salvarea documentului.')
        }

        uploadedCount++
        setStagedFiles((prev) =>
          prev.map((s) => (s.id === item.id ? { ...s, status: 'success' } : s))
        )
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Eroare la încărcare.'
        setStagedFiles((prev) =>
          prev.map((s) => (s.id === item.id ? { ...s, status: 'error', errorMessage: msg } : s))
        )
      }
    }

    setIsUploading(false)

    // Single refresh after batch completes if at least one file was uploaded
    if (uploadedCount > 0) {
      await refreshDocuments()
    }
  }

  // Handle Preview & Download
  const handlePreviewOrDownload = async (doc: ClientDocumentItem, isDownload: boolean = false) => {
    try {
      const res = await fetch(`/api/clients/${clientId}/documents/${doc.id}/signed-url`, {
        headers: sessionToken ? { 'x-vault-session': sessionToken } : {},
      })
      const data = await res.json()

      if (!res.ok || !data.signedUrl) {
        alert(data.error || 'Nu s-a putut deschide documentul.')
        return
      }

      if (isDownload) {
        const link = document.createElement('a')
        link.href = data.signedUrl
        link.download = doc.original_filename
        link.target = '_blank'
        document.body.appendChild(link)
        link.click()
        link.remove()
      } else {
        window.open(data.signedUrl, '_blank', 'noopener,noreferrer')
      }
    } catch {
      alert('Eroare la accesarea documentului.')
    }
  }

  // Handle Delete
  const handleDeleteConfirm = async () => {
    if (!deleteDoc || isDeleting) return

    setIsDeleting(true)
    try {
      const res = await fetch(`/api/clients/${clientId}/documents/${deleteDoc.id}`, {
        method: 'DELETE',
        headers: sessionToken ? { 'x-vault-session': sessionToken } : {},
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.error || 'Eroare la ștergerea documentului.')
      }

      setDeleteDoc(null)
      refreshDocuments()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Eroare la ștergere.'
      alert(msg)
    } finally {
      setIsDeleting(false)
    }
  }

  const getCategoryBadge = (cat: VaultDocumentCategory) => {
    const badges: Record<VaultDocumentCategory, { bg: string; text: string; border: string }> = {
      BULETIN: { bg: 'bg-blue-50 dark:bg-blue-950/60', text: 'text-blue-700 dark:text-blue-300', border: 'border-blue-200 dark:border-blue-800' },
      CONTRACT: { bg: 'bg-emerald-50 dark:bg-emerald-950/60', text: 'text-emerald-700 dark:text-emerald-300', border: 'border-emerald-200 dark:border-emerald-800' },
      RAPORT: { bg: 'bg-purple-50 dark:bg-purple-950/60', text: 'text-purple-700 dark:text-purple-300', border: 'border-purple-200 dark:border-purple-800' },
      FINANCIAR: { bg: 'bg-amber-50 dark:bg-amber-950/60', text: 'text-amber-700 dark:text-amber-300', border: 'border-amber-200 dark:border-amber-800' },
      ASIGURARE: { bg: 'bg-indigo-50 dark:bg-indigo-950/60', text: 'text-indigo-700 dark:text-indigo-300', border: 'border-indigo-200 dark:border-indigo-800' },
      IMOBIL: { bg: 'bg-cyan-50 dark:bg-cyan-950/60', text: 'text-cyan-700 dark:text-cyan-300', border: 'border-cyan-200 dark:border-cyan-800' },
      IDENTITATE: { bg: 'bg-rose-50 dark:bg-rose-950/60', text: 'text-rose-700 dark:text-rose-300', border: 'border-rose-200 dark:border-rose-800' },
      ALTELE: { bg: 'bg-slate-100 dark:bg-slate-800', text: 'text-slate-700 dark:text-slate-300', border: 'border-slate-200 dark:border-slate-700' },
    }
    const b = badges[cat] || badges.ALTELE
    return (
      <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold border ${b.bg} ${b.text} ${b.border}`}>
        {cat}
      </span>
    )
  }

  const filteredDocs = documents.filter((doc) => {
    if (selectedCategory !== 'ALL' && doc.category !== selectedCategory) return false
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim()
      const match =
        doc.original_filename.toLowerCase().includes(q) ||
        (doc.description && doc.description.toLowerCase().includes(q)) ||
        doc.category.toLowerCase().includes(q)
      if (!match) return false
    }
    return true
  })

  if (loadingStatus) {
    return (
      <div className="p-12 text-center bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
        <Loader2 className="w-6 h-6 animate-spin text-blue-600 mx-auto" />
        <p className="text-xs text-slate-500 mt-2">Se verifică securitatea Vault-ului privat...</p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-2xl bg-slate-950 text-white flex items-center justify-center shrink-0 shadow-xs">
            <Lock className="w-5 h-5 text-blue-400" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                🔐 Documente Private & Vault Securizat
              </h2>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-800">
                Layer 2 Encryption
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Zonă dedicată documentelor confidențiale pentru {clientName}. Stocare privată izolată.
            </p>
          </div>
        </div>

        {!isLocked && (
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={handleLockVault}
              className="gap-1.5 text-xs h-9 text-red-600 border-red-200 hover:bg-red-50 dark:hover:bg-red-950/40"
            >
              <Lock className="w-3.5 h-3.5 text-red-500" />
              <span>Blochează Vault</span>
            </Button>
          </div>
        )}
      </div>

      {/* STATE 1: Vault LOCKED */}
      {isLocked && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 max-w-md mx-auto shadow-sm space-y-5">
          <div className="text-center space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 flex items-center justify-center mx-auto">
              <Lock className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              🔒 Vault Blocat
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Introduceți parola de acces pentru a vizualiza documentele private.
            </p>
          </div>

          <form onSubmit={handleUnlock} className="space-y-4">
            <div>
              <Input
                type="password"
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="Introduceți parola de acces..."
                disabled={unlockLoading}
                className="text-center font-mono tracking-wider text-sm"
                autoFocus
              />
            </div>

            {unlockError && (
              <div className="p-3 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-xl text-xs font-semibold text-red-700 dark:text-red-300">
                {unlockError}
              </div>
            )}

            <Button
              type="submit"
              disabled={!passwordInput.trim() || unlockLoading}
              className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold gap-2 shadow-xs cursor-pointer h-10"
            >
              {unlockLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Verificare...</span>
                </>
              ) : (
                <>
                  <Unlock className="w-4 h-4" />
                  <span>Deschide Vault</span>
                </>
              )}
            </Button>
          </form>
        </div>
      )}

      {/* STATE 2: Vault UNLOCKED (Active Document Workspace) */}
      {!isLocked && (
        <div className="space-y-4">
          {/* Controls bar */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {/* Category tabs */}
              <button
                type="button"
                onClick={() => setSelectedCategory('ALL')}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                  selectedCategory === 'ALL'
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                    : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300 hover:bg-slate-200'
                }`}
              >
                Toate ({documents.length})
              </button>
              {VAULT_DOCUMENT_CATEGORIES.map((cat) => {
                const count = documents.filter((d) => d.category === cat).length
                if (count === 0 && selectedCategory !== cat) return null
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                      selectedCategory === cat
                        ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                        : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300 hover:bg-slate-200'
                    }`}
                  >
                    {cat} ({count})
                  </button>
                )
              })}
            </div>

            <div className="flex items-center gap-2">
              <div className="relative flex-1 sm:w-60">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Caută document..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-1 focus:ring-blue-500 text-slate-900 dark:text-white"
                />
              </div>

              <Button
                size="sm"
                onClick={() => setUploadModalOpen(true)}
                className="bg-blue-600 hover:bg-blue-700 text-white font-bold gap-1.5 h-8 text-xs shrink-0 shadow-xs cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>+ Încarcă document</span>
              </Button>
            </div>
          </div>

          {/* Document list */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden">
            {docsLoading ? (
              <div className="p-8 text-center">
                <Loader2 className="w-5 h-5 animate-spin text-blue-600 mx-auto" />
                <p className="text-xs text-slate-400 mt-2">Se încarcă documentele...</p>
              </div>
            ) : filteredDocs.length === 0 ? (
              <div className="p-12 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center mx-auto text-slate-400">
                  <FileText className="w-6 h-6" />
                </div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Niciun document în această secțiune
                </h3>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  Nu există documente private încărcate pentru această categorie. Folosiți butonul &quot;+ Încarcă document&quot; pentru a adăuga buletine, contracte sau rapoarte.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredDocs.map((doc) => (
                  <div
                    key={doc.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 flex items-center justify-center shrink-0">
                        <FileText className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-slate-900 dark:text-white text-xs sm:text-sm truncate">
                            {doc.original_filename}
                          </span>
                          {getCategoryBadge(doc.category)}
                        </div>

                        {doc.description && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">
                            {doc.description}
                          </p>
                        )}

                        <div className="flex items-center gap-3 text-[11px] text-slate-400 mt-1">
                          <span>{new Date(doc.created_at).toLocaleDateString('ro-RO', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                          <span>•</span>
                          <span>{(doc.file_size / 1024).toFixed(1)} KB</span>
                          {doc.uploaded_by && (
                            <>
                              <span>•</span>
                              <span>Încărcat de {doc.uploaded_by}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex items-center gap-1.5 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100 dark:border-slate-800">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handlePreviewOrDownload(doc, false)}
                        className="h-8 text-xs font-semibold gap-1"
                        title="Previzualizare document (link securizat temporar)"
                      >
                        <Eye className="w-3.5 h-3.5 text-blue-600" />
                        <span>Preview</span>
                      </Button>

                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handlePreviewOrDownload(doc, true)}
                        className="h-8 text-xs font-semibold gap-1"
                        title="Descărcare document"
                      >
                        <Download className="w-3.5 h-3.5 text-slate-600" />
                        <span>Descarcă</span>
                      </Button>

                      <button
                        type="button"
                        onClick={() => setDeleteDoc(doc)}
                        className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg transition cursor-pointer"
                        title="Șterge document"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL: Multi-File Upload in Vault */}
      <Modal
        isOpen={uploadModalOpen}
        onClose={() => {
          if (isUploading) return
          setUploadModalOpen(false)
          setStagedFiles([])
        }}
        title="+ ÎNCARCĂ DOCUMENTE ÎN VAULT"
        maxWidth="2xl"
      >
        <div className="text-xs text-neutral-500 mb-3">
          Adaugă documente confidențiale pentru <span className="font-semibold text-neutral-900 dark:text-white">{clientName}</span>. Puteți selecta mai multe fișiere simultan.
        </div>

        <div className="space-y-4 pt-1">
          {/* Hidden multi-file input */}
          <input
            ref={fileInputRef}
            type="file"
            multiple
            onChange={handleFilesSelected}
            accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx"
            className="hidden"
          />

          {/* Staging Area Header & Batch Controls */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700">
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploading}
                className="bg-blue-600 hover:bg-blue-700 text-white font-bold gap-1.5 h-8 text-xs cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Selectează fișiere</span>
              </Button>

              {stagedFiles.length > 0 && (
                <button
                  type="button"
                  onClick={() => !isUploading && setStagedFiles([])}
                  disabled={isUploading}
                  className="text-xs text-slate-500 hover:text-red-600 px-2 py-1 rounded transition cursor-pointer"
                >
                  Golește selecția
                </button>
              )}
            </div>

            {/* Batch Category Quick Apply */}
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 shrink-0">
                Categorie implicită:
              </span>
              <div className="w-36">
                <Select
                  value={uploadCategory}
                  onChange={(e) => {
                    const newCat = e.target.value as VaultDocumentCategory
                    setUploadCategory(newCat)
                    handleApplyCategoryToAll(newCat)
                  }}
                  disabled={isUploading}
                  options={VAULT_DOCUMENT_CATEGORIES.map((c) => ({
                    value: c,
                    label: c,
                  }))}
                />
              </div>
            </div>
          </div>

          {/* Staged files list or empty drop area */}
          {stagedFiles.length === 0 ? (
            <div
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-slate-200 dark:border-slate-700 hover:border-blue-400 dark:hover:border-blue-500 rounded-2xl p-8 text-center cursor-pointer transition bg-slate-50/50 dark:bg-slate-800/30"
            >
              <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 flex items-center justify-center mx-auto mb-3">
                <Upload className="w-6 h-6" />
              </div>
              <p className="text-xs font-bold text-slate-900 dark:text-white">
                Apasă pentru a alege fișiere (selecție multiplă)
              </p>
              <p className="text-[11px] text-slate-400 mt-1 max-w-sm mx-auto">
                Puteți selecta 5, 10 sau mai multe documente simultan. Formate acceptate: PDF, JPG, PNG, WEBP, DOCX, XLSX (max. 50MB per fișier).
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-500 px-1">
                <span>
                  Fișiere selectate: <strong className="text-slate-900 dark:text-white">{stagedFiles.length}</strong> (
                  {(stagedFiles.reduce((acc, f) => acc + f.file.size, 0) / (1024 * 1024)).toFixed(2)} MB)
                </span>
                <span className="text-[11px] text-slate-400">
                  {stagedFiles.filter((f) => f.status === 'success').length} încărcate •{' '}
                  {stagedFiles.filter((f) => f.status === 'error').length} erori •{' '}
                  {stagedFiles.filter((f) => f.status === 'idle').length} în așteptare
                </span>
              </div>

              <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
                {stagedFiles.map((item, idx) => (
                  <div
                    key={item.id}
                    className={`p-3 rounded-xl border text-xs transition space-y-2 ${
                      item.status === 'success'
                        ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800'
                        : item.status === 'error'
                        ? 'bg-red-50/50 dark:bg-red-950/20 border-red-200 dark:border-red-800'
                        : item.status === 'uploading'
                        ? 'bg-blue-50/50 dark:bg-blue-950/20 border-blue-200 dark:border-blue-800'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        {item.status === 'uploading' && (
                          <Loader2 className="w-4 h-4 text-blue-600 animate-spin shrink-0" />
                        )}
                        {item.status === 'success' && (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        )}
                        {item.status === 'error' && (
                          <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                        )}
                        {item.status === 'idle' && (
                          <FileText className="w-4 h-4 text-slate-400 shrink-0" />
                        )}

                        <span className="font-semibold text-slate-900 dark:text-white truncate">
                          {idx + 1}. {item.file.name}
                        </span>
                        <span className="text-[11px] text-slate-400 shrink-0">
                          ({(item.file.size / 1024).toFixed(1)} KB)
                        </span>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {item.status === 'success' && (
                          <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                            ✓ Încărcat
                          </span>
                        )}
                        {item.status === 'uploading' && (
                          <span className="text-[11px] font-semibold text-blue-600">
                            Se încarcă...
                          </span>
                        )}
                        {item.status === 'error' && (
                          <span className="text-[11px] font-bold text-red-600">
                            Eroare
                          </span>
                        )}

                        {item.status !== 'uploading' && item.status !== 'success' && (
                          <button
                            type="button"
                            onClick={() => handleRemoveStagedFile(item.id)}
                            disabled={isUploading}
                            className="p-1 text-slate-400 hover:text-red-600 rounded transition cursor-pointer"
                            title="Elimină fișierul din selecție"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Metadata controls per file (category and description) */}
                    {item.status !== 'success' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 border-t border-slate-100 dark:border-slate-800/60">
                        <div>
                          <Select
                            value={item.category}
                            onChange={(e) =>
                              handleUpdateStagedCategory(item.id, e.target.value as VaultDocumentCategory)
                            }
                            disabled={isUploading}
                            options={VAULT_DOCUMENT_CATEGORIES.map((c) => ({
                              value: c,
                              label: c,
                            }))}
                          />
                        </div>
                        <div>
                          <Input
                            value={item.description}
                            onChange={(e) => handleUpdateStagedDescription(item.id, e.target.value)}
                            placeholder="Descriere opțională..."
                            disabled={isUploading}
                            className="h-8 text-xs"
                          />
                        </div>
                      </div>
                    )}

                    {/* Error message and retry trigger */}
                    {item.status === 'error' && item.errorMessage && (
                      <div className="text-[11px] text-red-600 dark:text-red-400 bg-red-100/50 dark:bg-red-950/40 p-1.5 rounded-lg">
                        {item.errorMessage}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Modal Footer Controls */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                if (isUploading) return
                setUploadModalOpen(false)
                setStagedFiles([])
              }}
              disabled={isUploading}
            >
              {stagedFiles.every((f) => f.status === 'success') && stagedFiles.length > 0
                ? 'Închide'
                : 'Renunță'}
            </Button>

            <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
              {stagedFiles.some((f) => f.status === 'error') && !isUploading && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => handleBatchUpload(true)}
                  className="gap-1.5 text-red-600 border-red-200 hover:bg-red-50 text-xs"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>
                    Reîncearcă erorile ({stagedFiles.filter((f) => f.status === 'error').length})
                  </span>
                </Button>
              )}

              {stagedFiles.some((f) => f.status === 'idle') && (
                <Button
                  type="button"
                  onClick={() => handleBatchUpload(false)}
                  disabled={isUploading}
                  className="bg-blue-600 hover:bg-blue-700 text-white font-bold gap-2 cursor-pointer shadow-xs"
                >
                  {isUploading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Se încarcă documentele...</span>
                    </>
                  ) : (
                    <>
                      <Upload className="w-4 h-4" />
                      <span>
                        Încarcă {stagedFiles.filter((f) => f.status === 'idle' || f.status === 'error').length} documente
                      </span>
                    </>
                  )}
                </Button>
              )}

              {stagedFiles.length > 0 &&
                stagedFiles.every((f) => f.status === 'success') && (
                  <Button
                    type="button"
                    onClick={() => {
                      setUploadModalOpen(false)
                      setStagedFiles([])
                    }}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold gap-1.5"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Finalizează ({stagedFiles.length} încărcate)</span>
                  </Button>
                )}
            </div>
          </div>
        </div>
      </Modal>

      {/* MODAL: Delete Confirmation */}
      <Modal
        isOpen={Boolean(deleteDoc)}
        onClose={() => setDeleteDoc(null)}
        title="Confirmă Ștergerea Documentului"
        maxWidth="sm"
      >
        <div className="text-xs text-neutral-500 mb-3">
          Această acțiune este ireversibilă și va șterge documentul din stocarea privată securizată.
        </div>
        <div className="space-y-4 pt-2">
          <p className="text-xs text-slate-700 dark:text-slate-300">
            Sigur doriți să ștergeți documentul{' '}
            <strong className="font-semibold">{deleteDoc?.original_filename}</strong>?
          </p>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              variant="outline"
              onClick={() => setDeleteDoc(null)}
              disabled={isDeleting}
            >
              Renunță
            </Button>
            <Button
              onClick={handleDeleteConfirm}
              disabled={isDeleting}
              className="bg-red-600 hover:bg-red-700 text-white font-bold gap-2"
            >
              {isDeleting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Ștergere...</span>
                </>
              ) : (
                <span>Șterge Document</span>
              )}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
