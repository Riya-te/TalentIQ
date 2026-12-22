export const MAX_MESSAGE_LENGTH = 2000;

export const CHAT_MODES = {
  career: {
    id: 'career',
    label: 'Career Assistant',
    shortLabel: 'Career',
    tagline: 'Resume-grounded career strategy, skill-gap roadmaps, interview prep & cloud/DevOps guidance.',
    placeholder: 'Ask about your roadmap, resume bullet improvements, AWS/DevOps skills, or interview prep...',
    prompts: [
      'Help me prepare for a DevOps Engineer role.',
      'Review my current career roadmap and suggest next steps.',
      'How can I strengthen my resume bullet points?',
      'Run a technical mock interview for my target role.',
      'Compare required skills for AWS Cloud vs. DevOps roles.',
      'How should I prepare for software & cloud internships?',
    ],
  },
  study: {
    id: 'study',
    label: 'Study Assistant',
    shortLabel: 'Study',
    tagline: 'Subject explanations, exam-ready notes, short & long answers, MCQs, debugging & revision plans.',
    placeholder: 'Ask a subject question, request exam notes, MCQs, code debugging, or a revision timetable...',
    prompts: [
      'Explain deadlocks in Operating Systems with a diagram and examples.',
      'Prepare detailed examination notes on DBMS normalization (1NF–BCNF).',
      'Generate 10 MCQs on Computer Networks with an answer key.',
      'Explain recursion vs. iteration in Python with code examples.',
      'Create a realistic 7-day study plan for Data Structures & Algorithms.',
      'Give me short and long exam answers on ACID properties in DBMS.',
    ],
  },
};

export const STUDY_SUBJECTS = [
  'Operating Systems',
  'DBMS',
  'Computer Networks',
  'Data Structures & Algorithms',
  'Software Engineering',
  'Cloud & DevOps',
  'Python Programming',
  'JavaScript & Web Dev',
  'C++ / Java OOP',
  'AI & Machine Learning',
];

export const STUDY_QUICK_ACTIONS = [
  {
    id: 'exam_notes',
    title: 'Exam Notes',
    description: 'Definition, key concepts, diagram, examples & revision points.',
    buildPrompt: (subject, topic) =>
      `Prepare clear, structured examination notes for "${topic}" in ${subject}. Include definition, detailed explanation, a text-based diagram if useful, practical examples, and key revision points.`,
  },
  {
    id: 'short_long',
    title: 'Short & Long Answers',
    description: 'Exam-ready 2-mark/5-mark concise and 10-mark detailed answers.',
    buildPrompt: (subject, topic) =>
      `Give me both a concise short-answer (exam-ready) and a structured detailed long-answer for "${topic}" in ${subject}, including definition, explanation, advantages/disadvantages if relevant, and conclusion.`,
  },
  {
    id: 'mcqs',
    title: 'MCQ Practice',
    description: '10 multiple-choice questions with answer key & brief explanations.',
    buildPrompt: (subject, topic) =>
      `Generate 10 exam-style MCQs on "${topic}" in ${subject} with options A–D, followed by an answer key and concise explanation for each answer.`,
  },
  {
    id: 'code_debug',
    title: 'Code & Debugging',
    description: 'Walk through concepts, syntax, edge cases & debugging tips.',
    buildPrompt: (subject, topic) =>
      `Explain "${topic}" in ${subject} from a programming perspective with clean, runnable code examples, common mistakes to avoid, and how to debug them.`,
  },
  {
    id: 'study_plan',
    title: 'Study Timetable & Revision',
    description: 'Balanced 7-day plan with daily targets, practice & revision.',
    buildPrompt: (subject, topic) =>
      `Create a practical 7-day study timetable and revision planner covering "${topic}" in ${subject}. Use a day-by-day Markdown table with goals, practice tasks, and revision checkpoints.`,
  },
];

export const CAREER_SHORTCUTS = {
  interview: [
    {
      label: 'Technical Mock Interview',
      prompt: 'Conduct a realistic technical interview for my target role, starting with 5 progressively harder questions and feedback tips.',
    },
    {
      label: 'Project Walkthrough Prep',
      prompt: 'How should I explain my technical projects in an interview using a clear Problem–Architecture–Impact structure?',
    },
    {
      label: 'Behavioral STAR Answers',
      prompt: 'Give me a structured framework and 4 common behavioral interview questions with STAR-method guidance.',
    },
  ],
  jobs: [
    {
      label: 'Resume Bullet Rewrites',
      prompt: 'Show me a before-and-after comparison table demonstrating how to rewrite weak student resume bullets into strong impact-driven bullets.',
    },
    {
      label: 'Internship Prep Checklist',
      prompt: 'Build a step-by-step numbered checklist for preparing for software engineering and cloud internships over the next 8 weeks.',
    },
    {
      label: 'Decode Job Descriptions',
      prompt: 'Explain how to distinguish must-have required skills from nice-to-have preferred skills when prioritizing applications.',
    },
  ],
  cloudDevops: [
    {
      label: 'AWS Fundamentals Path',
      prompt: 'Create a numbered beginner-to-intermediate AWS learning path covering IAM, EC2, S3, VPC, and CloudWatch with practical lab ideas.',
    },
    {
      label: 'CI/CD Pipeline Hands-On',
      prompt: 'Explain how to build a portfolio-ready CI/CD pipeline with GitHub Actions and Docker, step by step.',
    },
    {
      label: 'Linux & Networking Essentials',
      prompt: 'List the core Linux, Bash, and networking concepts expected in entry-level DevOps interviews in a concise table.',
    },
  ],
};
