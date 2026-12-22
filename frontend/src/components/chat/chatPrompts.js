export const MAX_MESSAGE_LENGTH = 2000;

export const CHAT_MODES = {
  career: {
    id: 'career',
    label: 'Career Mode',
    shortLabel: 'Career',
    tagline: 'Career planning, resume review, interviews, cloud/DevOps paths & skill gaps.',
    placeholder: 'Ask about your DevOps roadmap, resume improvements, or interview prep...',
    prompts: [
      'Help me prepare for a DevOps Engineer role.',
      'Review my career roadmap.',
      'How can I improve my resume?',
      'Prepare me for a technical interview.',
      'Explain the skills required for AWS jobs.',
      'How should I prepare for internships?',
    ],
  },
  study: {
    id: 'study',
    label: 'Study Mode',
    shortLabel: 'Study',
    tagline: 'University exam notes, simple explanations, MCQs, code walkthroughs & study plans.',
    placeholder: 'Ask a subject question, request exam notes, MCQs, or a 7-day study plan...',
    prompts: [
      'Explain this topic in simple language.',
      'Prepare detailed examination notes.',
      'Generate 10 MCQs with answers.',
      'Explain this programming concept with examples.',
      'Create a 7-day study plan.',
      'Give me short and long examination answers.',
    ],
  },
};
