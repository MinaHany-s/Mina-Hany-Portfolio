export const profile = {
  name: 'Mina Hany',
  email: 'minahany0001@gmail.com',
  github: 'https://github.com/MinaHany-s',
  linkedin: 'https://www.linkedin.com/in/mina--hany/',
};

export const projects = [
  {
    id: 'notely',
    name: 'NOTELY',
    stack: ['React', 'Node.js', 'Express.js', 'MongoDB'],
    desktopImage: '/assets/projects/notely-signin-desktop.webp',
    mobileImage: '/assets/projects/notely-signin-mobile.webp',
    live: 'https://notelyy-drab.vercel.app/',
    api: 'https://notely-five-pied.vercel.app/',
    repositories: [
      { kind: 'frontend', url: 'https://github.com/MinaHany-s/NOTELY-WEBSITE' },
      { kind: 'backend', url: 'https://github.com/MinaHany-s/NOTELY' },
    ],
  },
  {
    id: 'cinemato',
    name: 'CINEMATO',
    stack: ['React', 'TypeScript', 'TMDB API'],
    desktopImage: '/assets/projects/cinemato-home-desktop.webp',
    mobileImage: '/assets/projects/cinemato-home-mobile.webp',
    live: 'https://cinemato-five.vercel.app/',
    repositories: [
      { kind: 'source', url: 'https://github.com/MinaHany-s/Cinemato' },
    ],
  },
  {
    id: 'quiz-app',
    name: 'QUIZ APP',
    stack: ['React', 'TypeScript', 'Open Trivia DB'],
    desktopImage: '/assets/projects/quiz-setup-desktop.webp',
    mobileImage: '/assets/projects/quiz-setup-mobile.webp',
    live: 'https://quiz-app-phi-one.vercel.app/',
    repositories: [
      { kind: 'source', url: 'https://github.com/MinaHany-s/Quiz-app' },
    ],
  },
];

export const competitivePhotos = [
  { src: '/assets/ECPCpics/main.webp', thumbSrc: '/assets/ECPCpics/main-640.webp', thumbWidth: 640, width: 1100, height: 742 },
  { src: '/assets/ECPCpics/pic1.webp', thumbSrc: '/assets/ECPCpics/pic1-480.webp', thumbWidth: 480, width: 1080, height: 720 },
  { src: '/assets/ECPCpics/pic2.webp', thumbSrc: '/assets/ECPCpics/pic2-480.webp', thumbWidth: 480, width: 860, height: 1147 },
  { src: '/assets/ECPCpics/pic3.webp', thumbSrc: '/assets/ECPCpics/pic3-480.webp', thumbWidth: 480, width: 1100, height: 825 },
  { src: '/assets/ECPCpics/pic4.webp', thumbSrc: '/assets/ECPCpics/pic4-480.webp', thumbWidth: 480, width: 1080, height: 720 },
];

export const stackGroups = [
  {
    id: 'backend',
    items: ['Node.js', 'Express.js', 'REST APIs', 'JWT'],
  },
  {
    id: 'frontend',
    items: ['React', 'TypeScript', 'JavaScript', 'Tailwind CSS', 'React Router', 'Axios'],
  },
  {
    id: 'databases',
    items: ['MongoDB', 'Mongoose'],
  },
  {
    id: 'tools',
    items: ['Git & GitHub', 'Postman', 'Vite', 'VS Code'],
  },
];
