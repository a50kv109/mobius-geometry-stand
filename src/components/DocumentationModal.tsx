/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { useI18n } from '../locales/i18n';
import { BookOpen, Compass, Layers, LayoutGrid, ShieldCheck, X } from 'lucide-react';

interface DocumentationModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const DocumentationModal: React.FC<DocumentationModalProps> = ({ isOpen, onClose }) => {
  const { t } = useI18n();
  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.docsModal.title}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#070a10]/85"
    >
      <div className="bg-[#0d121b] border border-slate-700 rounded-xl w-full max-w-3xl overflow-hidden shadow-2xl flex flex-col max-h-[85vh]">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-indigo-400" />
            <h3 className="text-white font-semibold text-sm">{t.docsModal.title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.docsModal.closeAria}
            className="text-slate-400 hover:text-white p-1 rounded hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto console-scroll space-y-5 text-slate-300 text-xs leading-relaxed flex-1">
          <section className="space-y-1.5">
            <h4 className="text-sm font-semibold text-white flex items-center gap-2">
              <Layers className="w-4 h-4 text-sky-400" />
              <span>{t.docsModal.sec1Title}</span>
            </h4>
            <p className="text-slate-400">{t.docsModal.sec1Body1}</p>
            <div className="bg-[#070a10] p-3 rounded-lg border border-slate-800 font-mono text-sky-300">
              {t.docsModal.sec1Formula}
            </div>
            <p className="text-slate-400">{t.docsModal.sec1Body2}</p>
          </section>

          <section className="space-y-1.5">
            <h4 className="text-sm font-semibold text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span>{t.docsModal.sec2Title}</span>
            </h4>
            <p className="text-slate-400">{t.docsModal.sec2Body}</p>
          </section>

          <section className="space-y-1.5">
            <h4 className="text-sm font-semibold text-white flex items-center gap-2">
              <Compass className="w-4 h-4 text-indigo-400" />
              <span>{t.docsModal.sec3Title}</span>
            </h4>
            <p className="text-slate-400">{t.docsModal.sec3Body}</p>
          </section>

          <section className="space-y-1.5">
            <h4 className="text-sm font-semibold text-white flex items-center gap-2">
              <LayoutGrid className="w-4 h-4 text-cyan-400" />
              <span>{t.docsModal.sec4Title}</span>
            </h4>
            <p className="text-slate-400">{t.docsModal.sec4Body}</p>
          </section>
        </div>

        <div className="flex items-center justify-end px-5 py-3 border-t border-slate-800 bg-[#0a0e16]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold rounded-lg transition-colors"
          >
            {t.docsModal.closeBtn}
          </button>
        </div>
      </div>
    </div>
  );
};
