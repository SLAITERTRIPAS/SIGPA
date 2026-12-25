import React from 'react';
import { useAcademic } from '../context/AcademicContext';
import { InstitutionHierarchyBlock, InstitutionLogo } from './InstitutionLogo';

interface DocumentHeaderProps {
  documentTitle: string;
  subtitle?: string;
  metaLine?: string;
  printOnly?: boolean;
  className?: string;
}

export function DocumentHeader({
  documentTitle,
  subtitle,
  metaLine,
  printOnly = true,
  className = '',
}: DocumentHeaderProps) {
  const { profile } = useAcademic();
  if (!profile) return null;

  return (
    <div
      data-pdf-doc-header="true"
      className={`${printOnly ? 'hidden print:flex' : 'flex'} items-start gap-4 border-b border-slate-300 pb-4 mb-5 ${className}`}
    >
      <InstitutionLogo size="lg" shape="circle" />
      <div className="min-w-0 flex-1">
        {subtitle ? (
          <p className="text-xs text-slate-700">{subtitle}</p>
        ) : (
          <InstitutionHierarchyBlock
            universityName={profile.universityName}
            universityAcronym={profile.universityAcronym}
            districtName={profile.districtName}
            facultyName={profile.facultyName}
            courseName={profile.courseName}
            regime={profile.regime}
            compact
          />
        )}
        <h2 className="text-base font-bold text-slate-900 leading-tight mt-2">
          {documentTitle}
        </h2>
        <p className="text-[11px] font-mono text-slate-600 mt-1 tabular-nums">
          {metaLine || `Estudante: ${profile.fullName} · Nº ${profile.studentNumber}`}
        </p>
      </div>
    </div>
  );
}
