export const ASSESSMENT_CATEGORIES = [
  { key: 'cloud_devops', label: 'Cloud & DevOps' },
  { key: 'programming', label: 'Programming' },
  { key: 'database', label: 'Database' },
  { key: 'web_development', label: 'Web Development' },
  { key: 'cs_fundamentals', label: 'Computer Science Fundamentals' },
];

export const SUBJECT_CATALOG = [
  { key: 'java', label: 'Java', category: 'programming' },
  { key: 'python', label: 'Python', category: 'programming' },
  { key: 'javascript', label: 'JavaScript', category: 'programming' },
  { key: 'cpp', label: 'C++', category: 'programming' },
  { key: 'sql', label: 'SQL', category: 'database' },
  { key: 'dbms', label: 'DBMS', category: 'database' },
  { key: 'dsa', label: 'Data Structures and Algorithms', category: 'cs_fundamentals' },
  { key: 'operating_systems', label: 'Operating Systems', category: 'cs_fundamentals' },
  { key: 'computer_networks', label: 'Computer Networks', category: 'cs_fundamentals' },
  { key: 'aws', label: 'AWS', category: 'cloud_devops' },
  { key: 'cloud_computing', label: 'Cloud Computing', category: 'cloud_devops' },
  { key: 'linux', label: 'Linux', category: 'cloud_devops' },
  { key: 'devops', label: 'DevOps', category: 'cloud_devops' },
  { key: 'docker', label: 'Docker', category: 'cloud_devops' },
  { key: 'kubernetes', label: 'Kubernetes', category: 'cloud_devops' },
  { key: 'react', label: 'React', category: 'web_development' },
  { key: 'nodejs', label: 'Node.js', category: 'web_development' },
];

export const DIFFICULTY_LEVELS = [
  { value: 'beginner', label: 'Beginner' },
  { value: 'intermediate', label: 'Intermediate' },
  { value: 'advanced', label: 'Advanced' },
];

export function getSubjectLabel(key) {
  return SUBJECT_CATALOG.find((s) => s.key === key)?.label || key;
}

export function formatDuration(seconds) {
  const s = Math.max(0, Math.round(Number(seconds) || 0));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}
