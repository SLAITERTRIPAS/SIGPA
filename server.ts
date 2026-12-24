import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'Chave GEMINI_API_KEY não configurada no servidor. Configure-a no painel Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

const DOCUMENT_MODEL_CHAIN = [
  'gemini-helium',
  'gemini-3.5-flash-lite',
  'gemini-4-hydrogen',
] as const;

function getErrorStatus(err: unknown): number | undefined {
  if (!err || typeof err !== 'object') return undefined;
  const e = err as { status?: unknown; statusCode?: unknown; code?: unknown };
  const candidate = Number(e.status ?? e.statusCode ?? e.code);
  return Number.isFinite(candidate) && candidate >= 400 && candidate < 600 ? candidate : undefined;
}

function isTransientGeminiError(err: unknown): boolean {
  const status = getErrorStatus(err);
  if (status === 429 || status === 500 || status === 502 || status === 503 || status === 504) {
    return true;
  }
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return /\b(503|502|504|429)\b|high demand|overloaded|unavailable|resource_exhausted|temporarily|try again later|etimedout|econnreset/i.test(
    msg
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function createDocumentInteractionWithFallback(
  ai: GoogleGenAI,
  params: Omit<Parameters<GoogleGenAI['interactions']['create']>[0], 'model' | 'stream'>
) {
  let lastError: unknown;

  for (let i = 0; i < DOCUMENT_MODEL_CHAIN.length; i += 1) {
    const model = DOCUMENT_MODEL_CHAIN[i];
    const maxAttempts = i === 0 ? 2 : 1;

    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        return await ai.interactions.create({
          ...params,
          model,
          stream: false,
        });
      } catch (err) {
        lastError = err;
        const transient = isTransientGeminiError(err);
        if (!transient) {
          throw err;
        }
        console.warn(
          `[Gemini Fallback] ${model} falhou (tentativa ${attempt}/${maxAttempts}):`,
          err instanceof Error ? err.message : String(err)
        );
        if (attempt < maxAttempts) {
          await sleep(600 * attempt);
        }
      }
    }
  }

  throw lastError;
}

function formatGeminiRouteError(err: unknown, defaultMessage: string): { status: number; message: string } {
  const rawMessage = err instanceof Error ? err.message : defaultMessage;
  if (isTransientGeminiError(err)) {
    return {
      status: 503,
      message:
        'O serviço de leitura automática está temporariamente sobrecarregado. Aguarde alguns segundos e tente carregar o documento novamente.',
    };
  }
  return {
    status: getErrorStatus(err) || 500,
    message: rawMessage || defaultMessage,
  };
}

interface CourseHint {
  code: string;
  name: string;
  semesterNumber: number;
}

function buildInputParts(
  mimeType: string,
  base64Data: string,
  promptText: string
): Array<
  | { type: 'document'; mime_type: string; data: string }
  | { type: 'image'; mime_type: string; data: string }
  | { type: 'text'; text: string }
> {
  const normalizedMime = mimeType.toLowerCase();
  if (normalizedMime === 'application/pdf') {
    return [
      { type: 'document', mime_type: 'application/pdf', data: base64Data },
      { type: 'text', text: promptText },
    ];
  }
  if (normalizedMime.startsWith('image/')) {
    return [
      { type: 'image', mime_type: normalizedMime, data: base64Data },
      { type: 'text', text: promptText },
    ];
  }

  const decodedText = Buffer.from(base64Data, 'base64').toString('utf8');
  return [
    {
      type: 'text',
      text: `${promptText}\n\n--- CONTEÚDO DO FICHEIRO ---\n${decodedText.slice(0, 120000)}`,
    },
  ];
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '20mb' }));

  app.post('/api/documents/parse-grade-statement', async (req, res) => {
    try {
      const { fileName, mimeType, base64Data, curriculumCourses } = req.body as {
        fileName?: string;
        mimeType?: string;
        base64Data?: string;
        curriculumCourses?: CourseHint[];
      };

      if (!mimeType || !base64Data) {
        res.status(400).json({ error: 'Ficheiro em falta ou formato inválido.' });
        return;
      }

      const ai = getGeminiClient();
      const hintsText =
        Array.isArray(curriculumCourses) && curriculumCourses.length > 0
          ? curriculumCourses
              .map(
                (c) =>
                  `- ${c.code} | ${c.name} | ${Math.ceil(c.semesterNumber / 2)}º Nível | ${c.semesterNumber}º Semestre`
              )
              .join('\n')
          : 'Sem plano curricular pré-carregado.';

      const prompt = [
        `Analisa o documento académico "${fileName || 'declaracao_notas'}" (Declaração de Notas, Pauta ou Caderneta extraída do sistema universitário).`,
        'Extrai TODAS as disciplinas apresentadas com as respectivas notas, nível, semestre e resultado.',
        'Regras de extracção:',
        '1. Mantém a escala de 0 a 20 valores. Se uma célula estiver vazia ou sem nota, devolve null.',
        '2. Se o documento indicar Nível (1, 2, 3, 4, 5) e/ou Semestre (1..10 ou 1º/2º semestre do nível), preenche "level" e "semesterNumber" (semestre global 1..10 quando determinável).',
        '3. Usa a lista curricular do estudante abaixo como referência para identificar o nome oficial, código e semestre da cadeira mesmo se houver pequenas diferenças ortográficas no documento:',
        hintsText,
      ].join('\n');

      const interaction = await createDocumentInteractionWithFallback(ai, {
        store: false,
        system_instruction:
          'És um especialista em leitura e extracção rigorosa de declarações de notas e pautas universitárias de Moçambique. Devolve apenas JSON válido conforme o schema.',
        input: buildInputParts(mimeType, base64Data, prompt),
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              detectedAcademicYear: {
                type: 'string',
                description: 'Ano lectivo principal detectado no documento (ex: 2025 ou 2026), ou string vazia.',
              },
              entries: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    courseCode: { type: 'string', description: 'Código da disciplina ou string vazia.' },
                    courseName: { type: 'string', description: 'Nome da disciplina.' },
                    level: { type: 'integer', nullable: true, description: 'Nível/Ano curricular (1 a 10) se indicado.' },
                    semesterNumber: {
                      type: 'integer',
                      nullable: true,
                      description: 'Número global do semestre (1 a 20) se determinável.',
                    },
                    academicYear: { type: 'string', description: 'Ano lectivo da disciplina ou string vazia.' },
                    frequencyGrade: { type: 'number', nullable: true, description: 'Média de frequência (0 a 20).' },
                    normalExamGrade: { type: 'number', nullable: true, description: 'Nota do exame normal (0 a 20).' },
                    recurrenceExamGrade: {
                      type: 'number',
                      nullable: true,
                      description: 'Nota do exame de recorrência (0 a 20).',
                    },
                    finalGrade: { type: 'number', nullable: true, description: 'Média final (0 a 20).' },
                    observation: { type: 'string', description: 'Observação (Admitido, Aprovado, Dispensado, Excluído) ou vazio.' },
                    result: { type: 'string', description: 'Resultado final (Aprovado, Reprovado, Admitido a recorrência) ou vazio.' },
                  },
                  required: [
                    'courseCode',
                    'courseName',
                    'level',
                    'semesterNumber',
                    'academicYear',
                    'frequencyGrade',
                    'normalExamGrade',
                    'recurrenceExamGrade',
                    'finalGrade',
                    'observation',
                    'result',
                  ],
                },
              },
            },
            required: ['detectedAcademicYear', 'entries'],
          },
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'Não foi possível extrair dados da declaração carregada.' });
        return;
      }

      const parsed = JSON.parse(rawText);
      res.json(parsed);
    } catch (err) {
      const { status, message } = formatGeminiRouteError(
        err,
        'Erro ao processar declaração de notas.'
      );
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/documents/parse-exam-calendar', async (req, res) => {
    try {
      const { fileName, mimeType, base64Data, curriculumCourses } = req.body as {
        fileName?: string;
        mimeType?: string;
        base64Data?: string;
        curriculumCourses?: CourseHint[];
      };

      if (!mimeType || !base64Data) {
        res.status(400).json({ error: 'Ficheiro em falta ou formato inválido.' });
        return;
      }

      const ai = getGeminiClient();
      const hintsText =
        Array.isArray(curriculumCourses) && curriculumCourses.length > 0
          ? curriculumCourses
              .map(
                (c) =>
                  `- ${c.code} | ${c.name} | ${Math.ceil(c.semesterNumber / 2)}º Nível | ${c.semesterNumber}º Semestre`
              )
              .join('\n')
          : 'Sem plano curricular pré-carregado.';

      const prompt = [
        `Analisa o documento "${fileName || 'calendario_exames'}" (Calendário de Exames e/ou Distribuição de Docentes por Cadeira).`,
        'Extrai TODOS os exames listados (Normais e de Recorrência) com data (YYYY-MM-DD), hora (HH:MM), sala, nível/semestre e o nome do docente atribuído à cadeira (se constar na linha, em coluna própria ou em tabela de regência/júri).',
        'Usa a lista curricular do estudante abaixo como referência para corresponder exactamente ao nome/código/semestre da cadeira:',
        hintsText,
      ].join('\n');

      const interaction = await createDocumentInteractionWithFallback(ai, {
        store: false,
        system_instruction:
          'És um especialista em leitura de calendários de exames universitários de Moçambique. Devolve apenas JSON válido conforme o schema, convertendo datas para YYYY-MM-DD e horas para HH:MM.',
        input: buildInputParts(mimeType, base64Data, prompt),
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              detectedAcademicYear: {
                type: 'string',
                description: 'Ano lectivo detectado no calendário ou string vazia.',
              },
              entries: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    courseCode: { type: 'string', description: 'Código da cadeira ou string vazia.' },
                    courseName: { type: 'string', description: 'Nome da cadeira.' },
                    level: { type: 'integer', nullable: true, description: 'Nível/Ano curricular (1 a 10).' },
                    semesterNumber: { type: 'integer', nullable: true, description: 'Semestre global (1 a 20).' },
                    examType: {
                      type: 'string',
                      enum: ['normal', 'recurrence'],
                      description: 'Tipo de exame: normal ou recurrence.',
                    },
                    examDate: { type: 'string', description: 'Data no formato YYYY-MM-DD ou vazio.' },
                    examTime: { type: 'string', description: 'Hora no formato HH:MM ou vazio.' },
                    examRoom: { type: 'string', description: 'Sala ou anfiteatro, ou vazio.' },
                    lecturerName: {
                      type: 'string',
                      description: 'Nome do docente atribuído/regente da cadeira, se presente no documento, ou vazio.',
                    },
                    lecturerCategory: { type: 'string', description: 'Categoria académica se presente, ou vazio.' },
                    lecturerContact: { type: 'string', description: 'Contacto do docente se presente, ou vazio.' },
                  },
                  required: [
                    'courseCode',
                    'courseName',
                    'level',
                    'semesterNumber',
                    'examType',
                    'examDate',
                    'examTime',
                    'examRoom',
                    'lecturerName',
                    'lecturerCategory',
                    'lecturerContact',
                  ],
                },
              },
            },
            required: ['detectedAcademicYear', 'entries'],
          },
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'Não foi possível extrair dados do calendário carregado.' });
        return;
      }

      const parsed = JSON.parse(rawText);
      res.json(parsed);
    } catch (err) {
      const { status, message } = formatGeminiRouteError(
        err,
        'Erro ao processar calendário de exames.'
      );
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/documents/parse-enrollment-proof', async (req, res) => {
    try {
      const { fileName, mimeType, base64Data, curriculumCourses } = req.body as {
        fileName?: string;
        mimeType?: string;
        base64Data?: string;
        curriculumCourses?: CourseHint[];
      };

      if (!mimeType || !base64Data) {
        res.status(400).json({ error: 'Ficheiro em falta ou formato inválido.' });
        return;
      }

      const ai = getGeminiClient();
      const hintsText =
        Array.isArray(curriculumCourses) && curriculumCourses.length > 0
          ? curriculumCourses
              .map(
                (c) =>
                  `- ${c.code} | ${c.name} | ${Math.ceil(c.semesterNumber / 2)}º Nível | ${c.semesterNumber}º Semestre`
              )
              .join('\n')
          : 'Sem plano curricular pré-carregado.';

      const prompt = [
        `Analisa o comprovativo de inscrição "${fileName || 'ficha_inscricao'}" (modelo Ficha de Inscrição Semestral universitária de Moçambique).`,
        'Extrai rigorosamente todos os campos presentes:',
        '1. Cabeçalho: número de inscrição (inscriptionNumber), indicação de via (copyLabel), data/hora de emissão (issuedAt).',
        '2. Dados do estudante: ano lectivo da inscrição com 4 dígitos exactos (academicYear, ex: "2021" de "Ano Lectivo: 2021" — NUNCA uses a data de impressão no rodapé "Impresso no dia"), nível numérico (level: se não estiver no cabeçalho, infere da coluna "Nível" da tabela de disciplinas, ex: "1º" -> 1), semestre no nível (semesterInLevel: 1 ou 2), nome completo (studentName), código/número do estudante (studentNumber), curso (courseName), extensão/faculdade (extensionName), campus (campusName), e eventuais dados de acesso EAD (eadPortalUrl, eadUsername).',
        '3. Lista de disciplinas inscritas (enrolledSubjects): ordem (order), nome da disciplina (courseName), nível (level), semestre (semesterInLevel) e turma (turma).',
        '4. Detalhes para pagamento das propinas (tuitionInstallments): título/mês (ex: Propina Maio de 2021), entidade, referência, montante e prazo de pagamento (dueDate), além das redes disponíveis (paymentNetworks, ex: BCI / SIMO rede / Ponto 24).',
        'Plano curricular do estudante para referência de correspondência de disciplinas:',
        hintsText,
      ].join('\n');

      const interaction = await createDocumentInteractionWithFallback(ai, {
        store: false,
        system_instruction:
          'És um especialista em leitura de Fichas de Inscrição Semestral de instituições de ensino superior de Moçambique. Devolve apenas JSON válido conforme o schema.',
        input: buildInputParts(mimeType, base64Data, prompt),
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              inscriptionNumber: { type: 'string' },
              copyLabel: { type: 'string' },
              issuedAt: { type: 'string' },
              academicYear: { type: 'string' },
              level: { type: 'integer', nullable: true },
              semesterInLevel: { type: 'integer', nullable: true },
              studentName: { type: 'string' },
              studentNumber: { type: 'string' },
              courseName: { type: 'string' },
              extensionName: { type: 'string' },
              campusName: { type: 'string' },
              eadPortalUrl: { type: 'string' },
              eadUsername: { type: 'string' },
              paymentNetworks: { type: 'string' },
              enrolledSubjects: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    order: { type: 'integer' },
                    courseName: { type: 'string' },
                    level: { type: 'integer', nullable: true },
                    semesterInLevel: { type: 'integer', nullable: true },
                    turma: { type: 'string' },
                  },
                  required: ['order', 'courseName', 'level', 'semesterInLevel', 'turma'],
                },
              },
              tuitionInstallments: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    label: { type: 'string' },
                    entity: { type: 'string' },
                    reference: { type: 'string' },
                    amount: { type: 'string' },
                    dueDate: { type: 'string' },
                  },
                  required: ['label', 'entity', 'reference', 'amount', 'dueDate'],
                },
              },
            },
            required: [
              'inscriptionNumber',
              'copyLabel',
              'issuedAt',
              'academicYear',
              'level',
              'semesterInLevel',
              'studentName',
              'studentNumber',
              'courseName',
              'extensionName',
              'campusName',
              'eadPortalUrl',
              'eadUsername',
              'paymentNetworks',
              'enrolledSubjects',
              'tuitionInstallments',
            ],
          },
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'Não foi possível extrair os dados da ficha de inscrição.' });
        return;
      }

      const parsed = JSON.parse(rawText);
      res.json(parsed);
    } catch (err) {
      const { status, message } = formatGeminiRouteError(
        err,
        'Erro ao processar comprovativo de inscrição.'
      );
      res.status(status).json({ error: message });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distPath, {
        setHeaders(res, filePath) {
          const base = path.basename(filePath);
          if (
            base === 'index.html' ||
            base === 'sw.js' ||
            base === 'registerSW.js' ||
            base === 'manifest.webmanifest'
          ) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
      plugins: [
        {
          name: 'disable-vite-client-ws',
          transform(code, id) {
            if (id.replace(/\\/g, '/').endsWith('/vite/dist/client/client.mjs')) {
              return {
                code: code
                  .replace(
                    'transport.connect(createHMRHandler(handleMessage));',
                    '/* HMR WebSocket disabled in this preview environment */'
                  )
                  .replace(
                    'else throw new SendBeforeConnectError("send was called before connect");',
                    'else return;'
                  ),
                map: null,
              };
            }
            return null;
          },
        },
      ],
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
