import { CourseType } from '../types/academic';

export interface MozUniversityCatalogEntry {
  id: string;
  name: string;
  acronym: string;
  province?: string;
  faculties: {
    id: string;
    name: string;
    courses: {
      id: string;
      name: string;
      academicDegree: string;
      durationYears: number;
      totalSemesters: number;
    }[];
  }[];
}

export const MOZAMBIQUE_PROVINCES_CATALOG: MozUniversityCatalogEntry[] = [
  {
    id: 'prov_maputo_cidade',
    name: 'Cidade de Maputo',
    acronym: 'MPM',
    faculties: [
      {
        id: 'fac_uem_cienc',
        name: 'Universidade Eduardo Mondlane (UEM) — Faculdade de Ciências',
        courses: [
          { id: 'crs_uem_inf', name: 'Licenciatura em Engenharia Informática', academicDegree: 'Licenciatura', durationYears: 4, totalSemesters: 8 },
          { id: 'crs_uem_mat', name: 'Licenciatura em Matemática', academicDegree: 'Licenciatura', durationYears: 4, totalSemesters: 8 },
          { id: 'crs_uem_fis', name: 'Licenciatura em Física', academicDegree: 'Licenciatura', durationYears: 4, totalSemesters: 8 },
        ],
      },
      {
        id: 'fac_uem_eng',
        name: 'Universidade Eduardo Mondlane (UEM) — Faculdade de Engenharia',
        courses: [
          { id: 'crs_uem_civil', name: 'Licenciatura em Engenharia Civil', academicDegree: 'Licenciatura', durationYears: 5, totalSemesters: 10 },
          { id: 'crs_uem_elect', name: 'Licenciatura em Engenharia Electrotécnica', academicDegree: 'Licenciatura', durationYears: 5, totalSemesters: 10 },
          { id: 'crs_uem_mec', name: 'Licenciatura em Engenharia Mecânica', academicDegree: 'Licenciatura', durationYears: 5, totalSemesters: 10 },
        ],
      },
      {
        id: 'fac_uem_med',
        name: 'Universidade Eduardo Mondlane (UEM) — Faculdade de Medicina',
        courses: [
          { id: 'crs_uem_med', name: 'Licenciatura em Medicina e Cirurgia', academicDegree: 'Licenciatura', durationYears: 6, totalSemesters: 12 },
        ],
      },
      {
        id: 'fac_up_maputo',
        name: 'Universidade Pedagógica de Maputo (UP-Maputo) — Fac. Ciências da Educação',
        courses: [
          { id: 'crs_up_psic', name: 'Licenciatura em Psicologia Educacional', academicDegree: 'Licenciatura', durationYears: 4, totalSemesters: 8 },
          { id: 'crs_up_ens_mat', name: 'Licenciatura em Ensino de Matemática', academicDegree: 'Licenciatura', durationYears: 4, totalSemesters: 8 },
        ],
      },
      {
        id: 'fac_isctem',
        name: 'Instituto Superior de Ciências e Tecnologia de Moçambique (ISCTEM)',
        courses: [
          { id: 'crs_isctem_gest', name: 'Licenciatura em Gestão de Empresas', academicDegree: 'Licenciatura', durationYears: 4, totalSemesters: 8 },
          { id: 'crs_isctem_dir', name: 'Licenciatura em Direito', academicDegree: 'Licenciatura', durationYears: 4, totalSemesters: 8 },
          { id: 'crs_isctem_eng', name: 'Licenciatura em Engenharia Informática e Telecomunicações', academicDegree: 'Licenciatura', durationYears: 4, totalSemesters: 8 },
        ],
      },
      {
        id: 'fac_A_mhl',
        name: 'Universidade A Politécnica',
        courses: [
          { id: 'crs_apolit_cont', name: 'Licenciatura em Contabilidade e Auditoria', academicDegree: 'Licenciatura', durationYears: 4, totalSemesters: 8 },
          { id: 'crs_apolit_dir', name: 'Licenciatura em Ciências Jurídicas', academicDegree: 'Licenciatura', durationYears: 4, totalSemesters: 8 },
        ],
      },
    ],
  },
  {
    id: 'prov_sofala',
    name: 'Província de Sofala (Beira)',
    acronym: 'SFL',
    faculties: [
      {
        id: 'fac_unizambeze',
        name: 'Universidade Zambeze (UniZambeze) — Fac. Ciências e Tecnologia',
        courses: [
          { id: 'crs_unizambeze_inf', name: 'Licenciatura em Engenharia Informática', academicDegree: 'Licenciatura', durationYears: 4, totalSemesters: 8 },
          { id: 'crs_unizambeze_amb', name: 'Licenciatura em Engenharia Ambiental', academicDegree: 'Licenciatura', durationYears: 4, totalSemesters: 8 },
        ],
      },
      {
        id: 'fac_ucm_beira',
        name: 'Universidade Católica de Moçambique (UCM) — Fac. de Medicina',
        courses: [
          { id: 'crs_ucm_med', name: 'Licenciatura em Medicina', academicDegree: 'Licenciatura', durationYears: 6, totalSemesters: 12 },
          { id: 'crs_ucm_econ', name: 'Licenciatura em Economia e Gestão', academicDegree: 'Licenciatura', durationYears: 4, totalSemesters: 8 },
        ],
      },
    ],
  },
  {
    id: 'prov_nampula',
    name: 'Província de Nampula',
    acronym: 'NPL',
    faculties: [
      {
        id: 'fac_unilurio_nampula',
        name: 'Universidade Lúrio (UniLúrio) — Campus de Nampula',
        courses: [
          { id: 'crs_unilurio_arq', name: 'Licenciatura em Arquitectura e Planeamento Físico', academicDegree: 'Licenciatura', durationYears: 5, totalSemesters: 10 },
          { id: 'crs_unilurio_nut', name: 'Licenciatura em Nutrição', academicDegree: 'Licenciatura', durationYears: 4, totalSemesters: 8 },
        ],
      },
    ],
  },
  {
    id: 'prov_gaza',
    name: 'Província de Gaza',
    acronym: 'GZA',
    faculties: [
      {
        id: 'fac_ispg',
        name: 'Instituto Superior Politécnico de Gaza (ISPG)',
        courses: [
          { id: 'crs_ispg_agro', name: 'Licenciatura em Engenharia Agronómica', academicDegree: 'Licenciatura', durationYears: 4, totalSemesters: 8 },
          { id: 'crs_ispg_zoot', name: 'Licenciatura em Zootecnia', academicDegree: 'Licenciatura', durationYears: 4, totalSemesters: 8 },
        ],
      },
    ],
  },
  {
    id: 'prov_manica',
    name: 'Província de Manica',
    acronym: 'MNC',
    faculties: [
      {
        id: 'prov_ispm',
        name: 'Instituto Superior Politécnico de Manica (ISPM)',
        courses: [
          { id: 'crs_ispm_minas', name: 'Licenciatura em Engenharia de Minas', academicDegree: 'Licenciatura', durationYears: 4, totalSemesters: 8 },
          { id: 'crs_ispm_transp', name: 'Licenciatura em Engenharia de Transportes e Logística', academicDegree: 'Licenciatura', durationYears: 4, totalSemesters: 8 },
        ],
      },
    ],
  },
];
