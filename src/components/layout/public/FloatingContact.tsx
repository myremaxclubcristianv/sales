'use client'

import React, { useEffect, useRef, useState } from 'react'
import { Phone, MessageSquare, X } from 'lucide-react'
import { SITE_CONFIG } from '@/lib/config/site'
import { PUBLIC_COPY, type PublicLang } from '@/lib/i18n/public-copy'

interface FloatingContactProps {
  lang?: PublicLang
  visible?: boolean
}

export function FloatingContact({ lang = 'ro', visible = true }: FloatingContactProps) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const copy = PUBLIC_COPY[lang].contactChannels

  useEffect(() => {
    if (!open) return

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false)
      }
    }

    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    document.addEventListener('mousedown', handlePointerDown)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      document.removeEventListener('mousedown', handlePointerDown)
    }
  }, [open])

  const isShown = visible || open

  return (
    <div
      ref={containerRef}
      className={`fixed bottom-5 right-5 z-40 flex flex-col items-end gap-2.5 transition-all duration-300 motion-reduce:transition-none ${
        isShown ? 'translate-y-0 opacity-100 pointer-events-auto' : 'translate-y-4 opacity-0 pointer-events-none'
      }`}
    >
      {open && (
        <div
          role="dialog"
          aria-label={copy.widgetTitle}
          className="w-72 rounded-2xl border border-slate-200 bg-white/95 backdrop-blur-md p-4 shadow-xl text-slate-900"
        >
          <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-100">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-950">{copy.widgetTitle}</p>
              <p className="text-[11px] text-slate-500 mt-0.5">{copy.widgetSubtitle}</p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close contact options"
              className="p-1 rounded-lg text-slate-400 hover:text-slate-950 hover:bg-slate-100 transition cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="pt-3 space-y-2">
            <a
              href={SITE_CONFIG.contact.primaryPhone.tel}
              className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 px-3 py-2.5 transition"
            >
              <span className="w-8 h-8 rounded-lg bg-slate-950 text-white flex items-center justify-center shrink-0">
                <Phone className="w-4 h-4" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block text-xs font-bold text-slate-950 font-mono">
                  {copy.callAction}
                </span>
                <span className="block text-[11px] text-slate-500">{copy.callNote}</span>
              </span>
            </a>

            <a
              href={SITE_CONFIG.contact.whatsapp.url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100/80 px-3 py-2.5 transition"
            >
              <span className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
                <MessageSquare className="w-4 h-4" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block text-xs font-bold text-emerald-950 font-mono">
                  {copy.whatsappAction}
                </span>
                <span className="block text-[11px] text-emerald-800">{copy.whatsappNote}</span>
              </span>
            </a>
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="dialog"
        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-slate-950 hover:bg-slate-800 text-white text-xs font-semibold tracking-wider uppercase shadow-lg border border-slate-800/80 transition cursor-pointer"
      >
        <Phone className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
        <span>{copy.widgetButton}</span>
      </button>
    </div>
  )
}
