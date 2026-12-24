import React, { useEffect, useState } from 'react';
import { useAcademic } from '../context/AcademicContext';
import { getInstitutionHierarchyLines } from '../utils/academicLevels';

interface InstitutionLogoProps {
  logoUrl?: string | null;
  acronym?: string;
  name?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'seal';
  shape?: 'circle' | 'rounded';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<InstitutionLogoProps['size']>, string> = {
  xs: 'w-7 h-7 text-[10px]',
  sm: 'w-9 h-9 text-xs',
  md: 'w-12 h-12 text-xs',
  lg: 'w-16 h-16 text-sm',
  seal: 'w-20 h-20 text-sm',
};

export function InstitutionLogo({
  logoUrl,
  acronym,
  name,
  size = 'md',
  shape = 'rounded',
  className = '',
}: InstitutionLogoProps) {
  const { profile, universities } = useAcademic();
  const [imgFailed, setImgFailed] = useState(false);

  const enrolledUniv = profile
    ? universities.find((u) => u.id === profile.universityId)
    : undefined;

  const resolvedUrl =
    logoUrl !== undefined
      ? logoUrl || ''
      : profile?.universityLogoUrl || enrolledUniv?.logoUrl || '';

  const resolvedAcronym = (
    acronym ||
    profile?.universityAcronym ||
    enrolledUniv?.acronym ||
    'IES'
  )
    .trim()
    .slice(0, 6);

  const resolvedName =
    name || profile?.universityName || enrolledUniv?.name || 'Instituição de Ensino';

  useEffect(() => {
    setImgFailed(false);
  }, [resolvedUrl]);

  const shapeClass = shape === 'circle' ? 'rounded-full' : 'rounded-lg';
  const sizeClass = SIZE_CLASSES[size];

  if (resolvedUrl && !imgFailed) {
    return (
      <div
        className={`${sizeClass} ${shapeClass} overflow-hidden bg-white border border-slate-200 flex items-center justify-center shrink-0 ${className}`}
      >
        <img
          src={resolvedUrl}
          alt={`Logotipo de ${resolvedName}`}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-contain p-0.5"
        />
      </div>
    );
  }

  return (
    <div
      className={`${sizeClass} ${shapeClass} bg-blue-950 text-white border border-blue-900 flex flex-col items-center justify-center font-semibold tracking-tight shrink-0 select-none ${className}`}
      title={resolvedName}
      aria-label={`Emblema institucional ${resolvedAcronym}`}
    >
      <span className="leading-none font-mono">{resolvedAcronym}</span>
    </div>
  );
}

export function InstitutionHierarchyBlock({
  universityName,
  universityAcronym,
  districtName,
  facultyName,
  courseName,
  regime,
  compact = false,
  align = 'left',
  className = '',
}: {
  universityName: string;
  universityAcronym?: string;
  districtName?: string;
  facultyName: string;
  courseName: string;
  regime?: string;
  compact?: boolean;
  align?: 'left' | 'center';
  className?: string;
}) {
  const lines = getInstitutionHierarchyLines({
    universityName,
    universityAcronym,
    districtName,
    facultyName,
    courseName,
    regime,
  });

  const textSize = compact ? 'text-xs' : 'text-sm';
  const alignClass = align === 'center' ? 'text-center' : 'text-left';

  return (
    <div className={`space-y-0.5 leading-snug ${textSize} ${alignClass} ${className}`}>
      <p className="font-semibold text-slate-900">{lines.universityLine}</p>
      {lines.extensionLine && (
        <p className="font-medium text-slate-700">{lines.extensionLine}</p>
      )}
      {lines.facultyLine && <p className="text-slate-600">· {lines.facultyLine}</p>}
      {lines.courseLine && (
        <p className="font-medium text-slate-800">· {lines.courseLine}</p>
      )}
    </div>
  );
}

export function InstitutionBackgroundWatermark({
  mode = 'viewport',
}: {
  mode?: 'viewport' | 'container';
}) {
  const { profile, universities } = useAcademic();
  const [imgFailed, setImgFailed] = useState(false);

  const enrolledUniv = profile
    ? universities.find((u) => u.id === profile.universityId)
    : undefined;

  const resolvedUrl = profile?.universityLogoUrl || enrolledUniv?.logoUrl || '';

  useEffect(() => {
    setImgFailed(false);
  }, [resolvedUrl]);

  if (!resolvedUrl || imgFailed) return null;

  const wrapperClass =
    mode === 'viewport'
      ? 'pointer-events-none select-none fixed inset-0 lg:left-64 print:left-0 flex items-center justify-center z-30 overflow-hidden'
      : 'pointer-events-none select-none absolute inset-0 flex items-center justify-center z-20 overflow-hidden';

  return (
    <div aria-hidden="true" className={wrapperClass}>
      <img
        src={resolvedUrl}
        alt=""
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className="w-[70%] h-[70%] object-contain opacity-[0.07] mix-blend-multiply"
      />
    </div>
  );
}

