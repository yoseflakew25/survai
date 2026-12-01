export const HERO_WORKFLOW_STAGES = [
  'plan',
  'questions',
  'collect',
  'report'
] as const;

export type HeroWorkflowStageId = (typeof HERO_WORKFLOW_STAGES)[number];

export const HERO_WORKFLOW_INTERVAL_MS = 6800;

export const HERO_DEMO = {
  org: 'Hope Youth Network',
  city: 'Addis Ababa',
  surveyTitle: 'Digital literacy among women from 15–45',
  surveyDescription:
    'Baseline for peri-urban digital skills programs — access, training experience, and next-step needs.',
  surveyId: 'SRV-2041',
  version: 'Draft · v0.8',
  language: 'EN',
  savedAgo: 'Saved 12s ago',
  statusDraft: 'Draft',
  statusLive: 'Live',
  goal: 'Understand barriers to digital skills uptake among women aged 15–45 in peri-urban Addis programs, so partners can fund the supports that raise completion.',
  goalChars: 186,
  goalMax: 280,
  titleExample: 'Digital literacy among women from 15–45',
  objectives: [
    'Map access to devices, data, and safe learning spaces by woreda',
    'Identify training drop-off reasons by age band and employment status',
    'Prioritize next-step services partners can fund in the next cycle'
  ],
  researchQuestions: [
    'What limits device and data access at home?',
    'Why do trainees drop mid-course?',
    'Which support would raise completion most?'
  ],
  audience: [
    'Women beneficiaries, ages 15–45',
    'Peri-urban Addis (Bole, Yeka, Kirkos)',
    'Amharic primary · English secondary'
  ],
  sections: [
    {
      title: 'Access & devices',
      description: 'Phone, data, and place to learn',
      count: 5,
      required: 4
    },
    {
      title: 'Training experience',
      description: 'Attendance, barriers, preferred times',
      count: 7,
      required: 6
    },
    {
      title: 'Demographic profile',
      description: 'Age, education, employment',
      count: 6,
      required: 4
    }
  ],
  readiness: [
    { label: 'Research goal', done: true, trailing: '1' },
    { label: 'Objectives', done: true, trailing: '3' },
    { label: 'Research questions', done: true, trailing: '3' },
    { label: 'Target respondents', done: true, trailing: '3' },
    { label: 'Proposed sections', done: true, trailing: '3' }
  ],
  questionsSection: {
    title: 'Demographic profile',
    subtitle: '6 questions · 4 required',
    count: 6
  },
  questions: [
    {
      index: 1,
      prompt: 'What is your age range?',
      help: 'Select the band that includes your current age.',
      type: 'Single choice',
      required: true,
      ai: false,
      findings: 0,
      options: ['15–19', '20–24', '25–34', '35–45']
    },
    {
      index: 2,
      prompt: 'What is your highest level of education completed?',
      help: null,
      type: 'Single choice',
      required: true,
      ai: true,
      findings: 0,
      options: [
        'Primary',
        'Secondary',
        'Tertiary',
        'Vocational / TVET',
        'Prefer not to say'
      ]
    },
    {
      index: 3,
      prompt: 'What is your current employment status?',
      help: null,
      type: 'Single choice',
      required: true,
      ai: true,
      findings: 1,
      options: [
        'Employed',
        'Self-employed',
        'Student',
        'Looking for work',
        'Not looking'
      ]
    },
    {
      index: 4,
      prompt: 'How often do you use a smartphone for learning?',
      help: 'Include short courses, YouTube, or messaging groups.',
      type: 'Single choice',
      required: false,
      ai: false,
      findings: 0,
      options: ['Daily', 'A few times a week', 'Rarely', 'Never']
    }
  ],
  reviewRail: {
    questionTotal: 18,
    sectionTotal: 3,
    status: '2 findings need review',
    clarity: '4.2 / 5',
    clarityPct: 84,
    biasPct: 78,
    lengthPct: 91,
    findingPreview: 'Leading phrasing on Q7 — “Don’t you agree the training was useful?”'
  },
  collect: {
    status: 'Live',
    subtitle: 'Link and QR for respondents',
    quotaUsed: 128,
    quotaMax: 200,
    responseDelta: [124, 125, 126, 127, 128, 128, 129],
    closes: 'Closes 18 Apr · 18:00 EAT',
    liveTitle: 'Your survey is live',
    liveHint: 'Share the link or QR — no account needed to answer.',
    url: 'https://survai.app/s/digi-lit-w45',
    quotaField: '200',
    closesField: '2026-04-18T18:00',
    channels: [
      { label: 'Link', value: 91 },
      { label: 'QR', value: 27 },
      { label: 'Field', value: 10 }
    ],
    recent: [
      { id: 'R-8841', place: 'Bole', ago: '2m ago' },
      { id: 'R-8839', place: 'Yeka', ago: '6m ago' },
      { id: 'R-8834', place: 'Kirkos', ago: '14m ago' },
      { id: 'R-8828', place: 'Yeka', ago: '21m ago' }
    ]
  },
  report: {
    title: 'Digital literacy findings — board brief',
    chips: [
      { icon: 'date', label: '12 Mar 2026' },
      { icon: 'model', label: 'Grounded' },
      { icon: 'ver', label: 'ver a3f91c02' },
      { icon: 'words', label: '1,240 words · 4 sections' },
      { icon: 'snap', label: 'Snapshot · 128 resp.' }
    ],
    exports: ['Save as PDF', 'Word', 'Donor pack', 'Regenerate'],
    sections: [
      {
        index: 1,
        title: 'Executive summary',
        words: 210,
        bullets: [
          'Distance to training sites is the strongest barrier (41% of respondents).',
          'Device access is uneven — urban cohorts report 2.1× higher smartphone access.',
          'Evening sessions are preferred by 68%, especially employed women.'
        ]
      },
      {
        index: 2,
        title: 'Key findings',
        words: 480,
        bullets: [
          'Peri-urban woredas show the steepest drop-off after week two.',
          'Transport stipends and nearer satellite sites map to the top barrier.',
          'Respondents ask for Amharic-first materials and peer mentors.'
        ]
      },
      {
        index: 3,
        title: 'Recommendations',
        words: 320,
        bullets: [
          'Pilot evening cohorts in Bole and Yeka before scaling.',
          'Bundle data support with device-lending for the lowest-access band.',
          'Report completion rates to donors monthly with woreda splits.'
        ]
      }
    ],
    chat: {
      starters: [
        'What are the top findings?',
        'Break down by region',
        'Draft a donor recommendation',
        'Compare age bands'
      ],
      user: 'Which barrier should we lead with for the donor brief?',
      assistant:
        'Lead with distance (41%). It is the strongest grounded signal and maps cleanly to a transport stipend or nearer satellite sites.',
      badge: 'Grounded',
      metrics: ['41%', 'n=128']
    }
  }
} as const;

export const HERO_PILL_TABS = [
  { id: 'plan', label: 'Plan', num: 1, stage: 'plan' as HeroWorkflowStageId | null },
  {
    id: 'questions',
    label: 'Questions',
    num: 2,
    stage: 'questions' as HeroWorkflowStageId | null
  },
  {
    id: 'collect',
    label: 'Collect',
    num: 3,
    stage: 'collect' as HeroWorkflowStageId | null
  },
  { id: 'respondents', label: 'Respondents', num: 4, stage: null },
  { id: 'analytics', label: 'Analytics', num: 5, stage: null },
  {
    id: 'report',
    label: 'Report',
    num: 6,
    stage: 'report' as HeroWorkflowStageId | null
  }
] as const;
