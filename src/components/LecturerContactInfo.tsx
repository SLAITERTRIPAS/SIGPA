import React from 'react';
import { Mail, Phone, UserCheck } from 'lucide-react';

interface LecturerContactInfoProps {
  lecturerName?: string;
  lecturerCategory?: string;
  lecturerContact?: string;
  compact?: boolean;
  onAssignClick?: () => void;
  className?: string;
}

function getContactHref(contact: string): { href: string; isEmail: boolean } | null {
  const trimmed = contact.trim();
  if (!trimmed) return null;
  if (trimmed.includes('@') && !/\s/.test(trimmed)) {
    return { href: `mailto:${trimmed}`, isEmail: true };
  }
  const emailMatch = trimmed.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  if (emailMatch) {
    return { href: `mailto:${emailMatch[0]}`, isEmail: true };
  }
  const phoneDigits = trimmed.replace(/[^\d+]/g, '');
  if (phoneDigits.length >= 7) {
    return { href: `tel:${phoneDigits}`, isEmail: false };
  }
  return null;
}

export function LecturerContactInfo({
  lecturerName = '',
  lecturerCategory = '',
  lecturerContact = '',
  compact = false,
  onAssignClick,
  className = '',
}: LecturerContactInfoProps) {
  const name = lecturerName.trim();
  const category = lecturerCategory.trim();
  const contact = lecturerContact.trim();
  const contactLink = contact ? getContactHref(contact) : null;

  if (!name) {
    return (
      <div className={`text-xs ${className}`}>
        {onAssignClick ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onAssignClick();
            }}
            className="text-amber-700 font-medium hover:underline cursor-pointer text-left"
          >
            Docente e contacto por atribuir
          </button>
        ) : (
          <span className="text-amber-700 font-medium">Docente e contacto por atribuir</span>
        )}
      </div>
    );
  }

  return (
    <div className={`${compact ? 'text-[11px]' : 'text-xs'} space-y-0.5 ${className}`}>
      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-slate-800">
        <UserCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
        <span className="font-medium text-slate-900">{name}</span>
        {category && <span className="text-slate-500">({category})</span>}
      </div>

      {contact ? (
        <div className="flex items-center gap-1.5 text-slate-600 pl-5">
          {contactLink ? (
            <a
              href={contactLink.href}
              onClick={(e) => e.stopPropagation()}
              className="inline-flex items-center gap-1 font-mono text-blue-900 hover:underline break-all"
              title={`Contactar docente: ${contact}`}
            >
              {contactLink.isEmail ? (
                <Mail className="w-3 h-3 shrink-0" />
              ) : (
                <Phone className="w-3 h-3 shrink-0" />
              )}
              <span>{contact}</span>
            </a>
          ) : (
            <span className="inline-flex items-center gap-1 font-mono text-slate-700 break-all">
              <Phone className="w-3 h-3 shrink-0 text-slate-500" />
              <span>{contact}</span>
            </span>
          )}
        </div>
      ) : (
        <div className="pl-5">
          {onAssignClick ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onAssignClick();
              }}
              className="text-[11px] text-amber-700 hover:underline cursor-pointer"
            >
              Contacto por registar
            </button>
          ) : (
            <span className="text-[11px] text-amber-700">Contacto por registar</span>
          )}
        </div>
      )}
    </div>
  );
}
