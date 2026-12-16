'use client';
// src/components/mcp/McpButton.tsx
//
// "MCP" button in the Navbar: opens a short guide to connecting cvenom to
// Claude.ai as a custom connector (server URL + OAuth client ID to copy).
// Rendered through a portal so it paints above the sticky header.

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { FiCheck, FiCopy, FiLink, FiX } from 'react-icons/fi';
import { useTranslations } from 'next-intl';

const MCP_URL = 'https://gateway.api0.ai/mcp/cvenom-mcp';
const MCP_CLIENT_ID = 'cvenom-mcp';

const CopyField: React.FC<{ label: string; value: string; copyLabel: string }> = ({ label, value, copyLabel }) => {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard unavailable: the value stays selectable */
    }
  };
  return (
    <div className="mb-2">
      <div className="mb-1 text-xs font-medium text-muted-foreground">{label}</div>
      <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2">
        <code className="min-w-0 flex-1 select-all break-all text-xs text-foreground">{value}</code>
        <button
          onClick={copy}
          className="shrink-0 rounded-md p-1.5 transition-colors hover:bg-secondary"
          aria-label={`${copyLabel}: ${label}`}
        >
          {copied ? <FiCheck className="h-4 w-4 text-green-600" /> : <FiCopy className="h-4 w-4" />}
        </button>
      </div>
    </div>
  );
};

const McpButton: React.FC = () => {
  const t = useTranslations('mcp');
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-sm font-medium transition-colors hover:bg-secondary"
        aria-label={t('buttonAriaLabel')}
        title={t('buttonAriaLabel')}
      >
        <FiLink className="h-3.5 w-3.5 text-primary" />
        <span className="hidden sm:inline">{t('buttonLabel')}</span>
      </button>

      {mounted && open && createPortal(
        <div
          className="fixed inset-0 z-[9999] overflow-y-auto bg-black/50 backdrop-blur-sm"
          onClick={() => setOpen(false)}
        >
          <div className="flex min-h-full items-center justify-center p-4">
            <div
              role="dialog"
              aria-modal="true"
              aria-label={t('title')}
              className="w-full max-w-lg rounded-xl border border-border bg-card p-6 shadow-lg"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-1 flex items-start justify-between gap-3">
                <h3 className="font-semibold text-foreground">{t('title')}</h3>
                <button
                  onClick={() => setOpen(false)}
                  className="rounded-md p-1 transition-colors hover:bg-secondary"
                  aria-label={t('close')}
                >
                  <FiX className="h-5 w-5" />
                </button>
              </div>
              <p className="mb-4 text-sm text-muted-foreground">{t('intro')}</p>

              <ol className="mb-4 list-decimal space-y-1.5 pl-5 text-sm text-foreground">
                <li>{t('step1')}</li>
                <li>{t('step2')}</li>
                <li>{t('step3')}</li>
                <li>{t('step4')}</li>
              </ol>

              <CopyField label={t('urlLabel')} value={MCP_URL} copyLabel={t('copy')} />
              <CopyField label={t('clientIdLabel')} value={MCP_CLIENT_ID} copyLabel={t('copy')} />

              <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-300">
                {t('warning')}
              </p>
              <p className="mt-3 text-xs text-muted-foreground">{t('examples')}</p>
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
};

export default McpButton;
